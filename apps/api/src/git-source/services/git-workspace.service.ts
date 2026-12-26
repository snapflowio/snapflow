/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { Injectable, type OnModuleInit } from '@nestjs/common';
import {
	type GitRemote,
	GitRemoteProtocol,
	type GitSshRemote,
	parseGitRemote,
} from '@snapflow/schemas/git-provider/utils/git-remote.util';
import { GIT_PROVIDER_ERRORS } from '../../git-provider/exceptions/git-provider.exception';
import { GitHttpService } from '../../git-provider/services/git-http.service';
import { resolveAllowedAddresses } from '../../infra/outbound/utils/outbound-lookup.util';
import { SshKeyService } from '../../ssh-key/services/ssh-key.service';
import { SshKnownHostService } from '../../ssh-key/services/ssh-known-host.service';
import {
	GIT_PROCESS,
	GIT_WORKSPACE,
	GIT_WORKSPACE_LANES,
} from '../constants/git-fetch.constants';
import { GitWorkspaceLane } from '../enums/git-workspace-lane.enum';
import { GIT_SOURCE_ERRORS } from '../exceptions/git-source.exception';
import type { GitWorkspace, RemoteRepository } from '../types/git-fetch.types';
import { directoryExceeds } from '../utils/directory-size.util';
import { FairSlots } from '../utils/fair-slots.util';
import {
	gitConfiguration,
	gitEnvironment,
	sshConfiguration,
} from '../utils/git-configuration.util';
import { startHttpsTunnel } from '../utils/https-tunnel.util';
import { isProcessRunning, processOutput } from '../utils/process.util';
import { startSshAgent } from '../utils/ssh-agent.util';

interface PreparedWorkspace {
	directory: string;
	repository: RemoteRepository;
	remote: GitRemote;
	signal: AbortSignal;
}

const ROOT = join(tmpdir(), GIT_WORKSPACE.ROOT_DIRECTORY);
const PROCESS_DIRECTORY = String(process.pid);

@Injectable()
export class GitWorkspaceService implements OnModuleInit {
	private readonly slots: Readonly<Record<GitWorkspaceLane, FairSlots>> = {
		[GitWorkspaceLane.ARCHIVE]: laneSlots(GitWorkspaceLane.ARCHIVE),
		[GitWorkspaceLane.BROWSE]: laneSlots(GitWorkspaceLane.BROWSE),
	};

	constructor(
		private readonly http: GitHttpService,
		private readonly sshKeys: SshKeyService,
		private readonly knownHosts: SshKnownHostService
	) {}

	onModuleInit(): Promise<void> {
		return removeAbandoned();
	}

	hasRoom(lane: GitWorkspaceLane, organizationId: string): boolean {
		return this.slots[lane].hasRoom(organizationId);
	}

	use<Result>(
		lane: GitWorkspaceLane,
		repository: RemoteRepository,
		signal: AbortSignal,
		work: (workspace: GitWorkspace) => Promise<Result>
	): Promise<Result> {
		return this.slots[lane].holding(repository.organizationId, signal, () =>
			this.withinLimits(lane, repository, signal, work)
		);
	}

	private async withinLimits<Result>(
		lane: GitWorkspaceLane,
		repository: RemoteRepository,
		stopped: AbortSignal,
		work: (workspace: GitWorkspace) => Promise<Result>
	): Promise<Result> {
		const remote = parseGitRemote(repository.url);
		if (!remote) throw GIT_PROVIDER_ERRORS.repositoryNotFound();
		const { TIMEOUT_MILLISECONDS } = GIT_WORKSPACE_LANES[lane];
		const deadline = AbortSignal.timeout(TIMEOUT_MILLISECONDS);
		const directory = await createDirectory();
		try {
			return await withinSize(
				directory,
				lane,
				AbortSignal.any([stopped, deadline]),
				(signal) =>
					this.connected({ directory, repository, remote, signal }, work)
			);
		} catch (error) {
			stopped.throwIfAborted();
			throw deadline.aborted
				? GIT_SOURCE_ERRORS.fetchTimedOut(TIMEOUT_MILLISECONDS)
				: error;
		} finally {
			await rm(directory, { recursive: true, force: true });
		}
	}

	private async connected<Result>(
		{ directory, repository, remote, signal }: PreparedWorkspace,
		work: (workspace: GitWorkspace) => Promise<Result>
	): Promise<Result> {
		const { policy } = this.http;
		await using _agent =
			remote.protocol === GitRemoteProtocol.SSH
				? await this.connectSsh(directory, repository, remote, signal)
				: null;
		await using tunnel = await startHttpsTunnel(policy);
		const tree = join(directory, GIT_WORKSPACE.TREE);
		await mkdir(tree);
		await writePrivateFiles(directory, {
			[GIT_WORKSPACE.GIT_CONFIG]: gitConfiguration(tunnel.url),
		});
		const run = (command: string, args: readonly string[], cwd: string) =>
			processOutput(command, args, {
				cwd,
				env: gitEnvironment(directory, policy),
				signal,
			});
		return await work({
			directory,
			tree,
			signal,
			git: (args, cwd = tree) => run(GIT_PROCESS.GIT, args, cwd),
			ssh: (args) =>
				run(
					GIT_PROCESS.SSH,
					['-F', join(directory, GIT_WORKSPACE.SSH_CONFIG), ...args],
					directory
				),
		});
	}

	private async connectSsh(
		directory: string,
		{ organizationId, sshKeyId }: RemoteRepository,
		remote: GitSshRemote,
		signal: AbortSignal
	): Promise<AsyncDisposable> {
		if (!sshKeyId) throw GIT_PROVIDER_ERRORS.sshKeyRequired();
		const [{ address }] = await this.http.use(remote.host, () =>
			resolveAllowedAddresses(remote.host, this.http.policy)
		);
		const hostKey = await this.knownHosts.expectedKey(organizationId, remote);
		await writePrivateFiles(directory, {
			[GIT_WORKSPACE.KNOWN_HOSTS]: hostKey ? `${remote.host} ${hostKey}\n` : '',
			[GIT_WORKSPACE.SSH_CONFIG]: sshConfiguration(directory, remote, address),
		});
		return startSshAgent(
			join(directory, GIT_WORKSPACE.AGENT_SOCKET),
			await this.sshKeys.usePrivateKey(organizationId, sshKeyId),
			signal
		);
	}
}

function laneSlots(lane: GitWorkspaceLane): FairSlots {
	const limits = GIT_WORKSPACE_LANES[lane];
	return new FairSlots(
		limits.CONCURRENT_FETCHES,
		limits.CONCURRENT_FETCHES_PER_ORGANIZATION
	);
}

function tooLarge(lane: GitWorkspaceLane): Error {
	const { MAXIMUM_BYTES } = GIT_WORKSPACE_LANES[lane];
	return lane === GitWorkspaceLane.BROWSE
		? GIT_SOURCE_ERRORS.tooLargeToBrowse(MAXIMUM_BYTES)
		: GIT_SOURCE_ERRORS.tooLarge(MAXIMUM_BYTES);
}

async function writePrivateFiles(
	directory: string,
	files: Readonly<Record<string, string>>
): Promise<void> {
	for (const [name, content] of Object.entries(files)) {
		await writeFile(join(directory, name), content, {
			mode: GIT_WORKSPACE.PRIVATE_FILE_MODE,
		});
	}
}

async function withinSize<Result>(
	directory: string,
	lane: GitWorkspaceLane,
	stopped: AbortSignal,
	work: (signal: AbortSignal) => Promise<Result>
): Promise<Result> {
	const exceeded = new AbortController();
	const finished = new AbortController();
	const watching = watchSize(directory, lane, exceeded, finished.signal);
	try {
		return await work(AbortSignal.any([stopped, exceeded.signal]));
	} catch (error) {
		stopped.throwIfAborted();
		exceeded.signal.throwIfAborted();
		throw error;
	} finally {
		finished.abort();
		await watching;
	}
}

async function watchSize(
	directory: string,
	lane: GitWorkspaceLane,
	exceeded: AbortController,
	finished: AbortSignal
): Promise<void> {
	const { MAXIMUM_BYTES } = GIT_WORKSPACE_LANES[lane];
	try {
		while (!(finished.aborted || exceeded.signal.aborted)) {
			await sleep(GIT_WORKSPACE.SIZE_CHECK_MILLISECONDS, undefined, {
				signal: finished,
			});
			if (await directoryExceeds(directory, MAXIMUM_BYTES)) {
				exceeded.abort(tooLarge(lane));
			}
		}
	} catch (error) {
		if (!finished.aborted) exceeded.abort(error);
	}
}

async function createDirectory(): Promise<string> {
	const own = join(ROOT, PROCESS_DIRECTORY);
	await mkdir(own, { recursive: true });
	return mkdtemp(join(own, GIT_WORKSPACE.DIRECTORY_PREFIX));
}

async function removeAbandoned(): Promise<void> {
	await mkdir(ROOT, { recursive: true });
	for (const name of await readdir(ROOT)) {
		if (name !== PROCESS_DIRECTORY && isProcessRunning(Number(name))) continue;
		await rm(join(ROOT, name), { recursive: true, force: true });
	}
}
