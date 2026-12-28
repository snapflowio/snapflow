/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { once } from 'node:events';
import { connect, type Socket } from 'node:net';
import { Injectable } from '@nestjs/common';
import type { GitSshRemote } from '@snapflow/schemas/git-provider/utils/git-remote.util';
import ssh2, {
	type Client,
	type ClientChannel,
	type ConnectConfig,
	type ServerHostKeyAlgorithm,
} from 'ssh2';
import { OutboundResponseSizeError } from '../../infra/outbound/exceptions/outbound-response-size.exception';
import { readLimitedBody } from '../../infra/outbound/utils/outbound-body.util';
import { resolveAllowedAddresses } from '../../infra/outbound/utils/outbound-lookup.util';
import { SshKeyService } from '../../ssh-key/services/ssh-key.service';
import {
	hostKeyChanged,
	SshKnownHostService,
} from '../../ssh-key/services/ssh-known-host.service';
import {
	hostKeyText,
	keyAlgorithm,
} from '../../ssh-key/utils/ssh-public-key.util';
import { GIT_REFERENCES } from '../constants/git-provider.constants';
import { GIT_PROVIDER_ERRORS } from '../exceptions/git-provider.exception';
import { parseReferences } from '../utils/git-references.util';
import { gitRemoteCommand } from '../utils/git-remote-command.util';
import { GitHttpService } from './git-http.service';

const FLUSH_PACKET = '0000';
const AUTHENTICATION_LEVEL = 'client-authentication';
const HOST_KEY_ALGORITHMS: ReadonlyMap<string, ServerHostKeyAlgorithm[]> =
	new Map<string, ServerHostKeyAlgorithm[]>([
		['ssh-ed25519', ['ssh-ed25519']],
		['ecdsa-sha2-nistp256', ['ecdsa-sha2-nistp256']],
		['ecdsa-sha2-nistp384', ['ecdsa-sha2-nistp384']],
		['ecdsa-sha2-nistp521', ['ecdsa-sha2-nistp521']],
		['ssh-rsa', ['rsa-sha2-512', 'rsa-sha2-256']],
	]);

@Injectable()
export class GitSshService {
	constructor(
		private readonly http: GitHttpService,
		private readonly sshKeys: SshKeyService,
		private readonly knownHosts: SshKnownHostService
	) {}

	async list(
		organizationId: string,
		sshKeyId: string,
		remote: GitSshRemote
	): Promise<Map<string, string>> {
		const privateKey = await this.sshKeys.usePrivateKey(
			organizationId,
			sshKeyId
		);
		const expected = await this.knownHosts.expectedKey(organizationId, remote);
		const { advertisement, hostKey } = await this.advertisement(
			remote,
			privateKey,
			expected
		);
		if (!expected) {
			await this.knownHosts.trust(organizationId, remote, hostKey);
		}
		return parseReferences(advertisement);
	}

	private async advertisement(
		remote: GitSshRemote,
		privateKey: string,
		expected: string | null
	): Promise<{ advertisement: Buffer; hostKey: string }> {
		const socket = await this.socket(remote);
		const client = new ssh2.Client();
		let hostKey = '';
		const config: ConnectConfig = {
			sock: socket,
			username: remote.username,
			privateKey,
			readyTimeout: this.http.policy.connectTimeoutMilliseconds,
			algorithms: {
				serverHostKey: hostKeyAlgorithms(expected),
			},
			hostVerifier: (key: Buffer) => {
				hostKey = hostKeyText(key);
				return !expected || hostKey === expected;
			},
		};
		const timeout = AbortSignal.timeout(
			this.http.policy.totalTimeoutMilliseconds
		);
		const abort = () => client.destroy();
		timeout.addEventListener('abort', abort, { once: true });
		client.on('error', () => undefined);
		try {
			const ready = once(client, 'ready', { signal: timeout });
			client.connect(config);
			await ready;
			return {
				advertisement: await readAdvertisement(client, remote.path),
				hostKey,
			};
		} catch (error) {
			if (expected && hostKey && hostKey !== expected) {
				throw hostKeyChanged(remote.host, expected, hostKey);
			}
			throw isAuthenticationFailure(error)
				? GIT_PROVIDER_ERRORS.accessRefused(remote.host)
				: error;
		} finally {
			timeout.removeEventListener('abort', abort);
			client.destroy();
		}
	}

	private async socket({ host, port }: GitSshRemote): Promise<Socket> {
		const { policy } = this.http;
		const [{ address }] = await resolveAllowedAddresses(host, policy);
		const socket = connect({ host: address, port });
		try {
			await once(socket, 'connect', {
				signal: AbortSignal.timeout(policy.connectTimeoutMilliseconds),
			});
			return socket;
		} catch (error) {
			socket.destroy();
			throw error;
		}
	}
}

async function readAdvertisement(
	client: Client,
	path: string
): Promise<Buffer> {
	const channel = await new Promise<ClientChannel>((resolve, reject) => {
		client.exec(
			gitRemoteCommand(GIT_REFERENCES.SERVICE, path),
			(error, stream) => {
				if (error) reject(error);
				else resolve(stream);
			}
		);
	});
	let exitCode: number | null = null;
	channel.once('exit', (code: number | null) => {
		exitCode = code;
	});
	channel.stderr.resume();
	channel.write(FLUSH_PACKET);
	const { body, truncated } = await readLimitedBody(
		channel,
		GIT_REFERENCES.MAXIMUM_BYTES
	);
	if (truncated) {
		throw new OutboundResponseSizeError(GIT_REFERENCES.MAXIMUM_BYTES);
	}
	if (exitCode || body.length === 0) {
		throw GIT_PROVIDER_ERRORS.repositoryNotFound();
	}
	return body;
}

function hostKeyAlgorithms(expected: string | null): ServerHostKeyAlgorithm[] {
	const preferred = HOST_KEY_ALGORITHMS.get(keyAlgorithm(expected ?? '')) ?? [];
	const accepted = [...HOST_KEY_ALGORITHMS.values()].flat();
	return [...new Set([...preferred, ...accepted])];
}

function isAuthenticationFailure(error: unknown): boolean {
	return (
		error instanceof Error &&
		'level' in error &&
		error.level === AUTHENTICATION_LEVEL
	);
}
