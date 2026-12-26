/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createHash, randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { rename } from 'node:fs/promises';
import { join } from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import {
	HttpStatus,
	Injectable,
	type OnApplicationShutdown,
} from '@nestjs/common';
import {
	GitRemoteProtocol,
	parseGitRemote,
} from '@snapflow/schemas/git-provider/utils/git-remote.util';
import { Agent, type Dispatcher, request } from 'undici';
import { chunks } from '../../common/utils/array-chunks.util';
import { forEachConcurrently } from '../../common/utils/concurrency/for-each-concurrently.util';
import { GIT_REQUEST } from '../../git-provider/constants/git-provider.constants';
import { GitResponseError } from '../../git-provider/exceptions/git-response.exception';
import { GitHttpService } from '../../git-provider/services/git-http.service';
import { gitRemoteCommand } from '../../git-provider/utils/git-remote-command.util';
import {
	OUTBOUND_GET_METHOD,
	OUTBOUND_LOCATION_HEADER,
} from '../../infra/outbound/constants/outbound.constants';
import type { OutboundHop } from '../../infra/outbound/types/outbound.types';
import { guardedConnector } from '../../infra/outbound/utils/outbound-connector.util';
import {
	isRedirectStatus,
	redirectHop,
} from '../../infra/outbound/utils/outbound-redirect.util';
import { parseOutboundUrl } from '../../infra/outbound/utils/outbound-url.util';
import { GIT_LFS, GIT_WORKSPACE } from '../constants/git-fetch.constants';
import { GIT_SOURCE_ERRORS } from '../exceptions/git-source.exception';
import { ProcessFailedError } from '../exceptions/process-failed.exception';
import {
	type LfsEndpoint,
	lfsBatchSchema,
	lfsEndpointSchema,
} from '../schemas/git-lfs.schema';
import type { GitWorkspace } from '../types/git-fetch.types';
import {
	type LfsFile,
	lfsFiles,
	lfsRepositories,
} from '../utils/lfs-pointer.util';

const TRAILING_SLASHES = /\/+$/;
const GIT_SUFFIX = /(?:\.git)?\/*$/;

@Injectable()
export class GitLfsService implements OnApplicationShutdown {
	private readonly dispatcher: Dispatcher;

	constructor(private readonly http: GitHttpService) {
		this.dispatcher = new Agent({
			connect: guardedConnector(http.policy),
			headersTimeout: GIT_LFS.STALLED_MILLISECONDS,
			bodyTimeout: GIT_LFS.STALLED_MILLISECONDS,
		});
	}

	onApplicationShutdown(): Promise<void> {
		return this.dispatcher.close();
	}

	async download(workspace: GitWorkspace): Promise<void> {
		for (const repository of await lfsRepositories(workspace)) {
			const files = await lfsFiles(workspace, repository);
			if (files.length === 0) continue;
			const endpoint = await this.endpoint(workspace, repository);
			for (const batch of chunks(files, GIT_LFS.BATCH_SIZE)) {
				await this.downloadBatch(workspace, endpoint, batch);
			}
		}
	}

	private async endpoint(
		{ git, ssh, signal }: GitWorkspace,
		repository: string
	): Promise<LfsEndpoint> {
		const configured = await optionalValue(signal, () =>
			git(
				[
					'config',
					'--blob',
					`HEAD:${GIT_LFS.CONFIGURATION_FILE}`,
					'--get',
					'lfs.url',
				],
				repository
			)
		);
		const address =
			configured ??
			(await git(['config', '--get', 'remote.origin.url'], repository))
				.toString()
				.trim();
		const remote = parseGitRemote(address);
		if (remote?.protocol === GitRemoteProtocol.SSH) {
			const { username, host, port, path } = remote;
			const answer = await ssh([
				'-p',
				String(port),
				`${username}@${host}`,
				`${gitRemoteCommand(GIT_LFS.AUTHENTICATE_COMMAND, path)} ${GIT_LFS.OPERATION}`,
			]);
			return lfsEndpointSchema.parse(JSON.parse(answer.toString()));
		}
		return {
			href: configured
				? address
				: address.replace(GIT_SUFFIX, `.git${GIT_LFS.HTTP_ENDPOINT_SUFFIX}`),
			header: {},
		};
	}

	private async downloadBatch(
		workspace: GitWorkspace,
		{ href, header }: LfsEndpoint,
		files: readonly LfsFile[]
	): Promise<void> {
		const url = new URL(
			`${href.replace(TRAILING_SLASHES, '')}${GIT_LFS.BATCH_PATH}`
		);
		const { objects } = await this.http.use(url.host, async () => {
			const response = await this.http.fetch(url, {
				method: 'POST',
				headers: {
					...header,
					accept: GIT_LFS.OBJECT_MEDIA_TYPE,
					'content-type': GIT_LFS.OBJECT_MEDIA_TYPE,
					'user-agent': GIT_REQUEST.USER_AGENT,
				},
				body: JSON.stringify({
					operation: GIT_LFS.OPERATION,
					transfers: [GIT_LFS.TRANSFER],
					objects: files.map(({ oid, size }) => ({ oid, size })),
				}),
			});
			if (!response.ok) throw new GitResponseError(response);
			return lfsBatchSchema.parse(await response.json());
		});
		const answers = new Map(objects.map((object) => [object.oid, object]));
		await forEachConcurrently(
			files,
			GIT_LFS.CONCURRENT_DOWNLOADS,
			async (file) => {
				const answer = answers.get(file.oid);
				const action = answer?.actions?.download;
				if (!action) {
					throw GIT_SOURCE_ERRORS.largeFileUnavailable(
						file.oid,
						answer?.error?.message
					);
				}
				await this.http.use(new URL(action.href).host, () =>
					this.save(workspace, file, action)
				);
			}
		);
	}

	private async save(
		{ directory, signal }: GitWorkspace,
		file: LfsFile,
		{ href, header }: LfsEndpoint
	): Promise<void> {
		const body = await this.open(href, header, signal);
		const digest = createHash(GIT_LFS.DIGEST_ALGORITHM);
		let size = 0;
		const checked = new Transform({
			transform(chunk: Buffer, _, done) {
				size += chunk.byteLength;
				digest.update(chunk);
				if (size > file.size)
					done(GIT_SOURCE_ERRORS.largeFileCorrupt(file.oid));
				else done(null, chunk);
			},
		});
		const download = join(
			directory,
			`${GIT_WORKSPACE.LARGE_FILE}-${randomUUID()}`
		);
		await pipeline(
			body,
			checked,
			createWriteStream(download, { mode: file.mode }),
			{ signal }
		);
		if (digest.digest('hex') !== file.oid) {
			throw GIT_SOURCE_ERRORS.largeFileCorrupt(file.oid);
		}
		await rename(download, file.path);
	}

	private async open(
		href: string,
		headers: LfsEndpoint['header'],
		signal: AbortSignal
	): Promise<Dispatcher.ResponseData['body']> {
		const { policy } = this.http;
		let hop: OutboundHop = {
			url: parseOutboundUrl(href, policy),
			method: OUTBOUND_GET_METHOD,
			headers,
		};
		for (let redirects = 0; ; redirects += 1) {
			const response = await request(hop.url, {
				dispatcher: this.dispatcher,
				method: hop.method,
				headers: hop.headers,
				signal,
			});
			if (response.statusCode === HttpStatus.OK) return response.body;
			await response.body.dump();
			if (
				redirects === GIT_LFS.MAXIMUM_REDIRECTS ||
				!isRedirectStatus(response.statusCode)
			) {
				throw GIT_SOURCE_ERRORS.largeFileRefused(
					hop.url.host,
					response.statusCode
				);
			}
			hop = redirectHop(
				hop,
				response.statusCode,
				response.headers[OUTBOUND_LOCATION_HEADER],
				policy
			);
		}
	}
}

async function optionalValue(
	signal: AbortSignal,
	read: () => Promise<Buffer>
): Promise<string | null> {
	try {
		return (await read()).toString().trim() || null;
	} catch (error) {
		signal.throwIfAborted();
		if (error instanceof ProcessFailedError) return null;
		throw error;
	}
}
