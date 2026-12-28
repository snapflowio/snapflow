/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { InjectRedis } from '@nestjs-modules/ioredis';
import { Redis } from 'ioredis';
import { runWithAbortSignal } from '../../common/utils/concurrency/abort-scope.util';
import { sha256Hex } from '../../common/utils/sha256.util';
import { addDays } from '../../common/utils/time.util';
import type { DeploymentStepContext } from '../../deployment/types/deployment-handler.types';
import { RedisLockProvider } from '../../infra/redis/providers/redis-lock.provider';
import {
	BUILD_CONTEXT_REUPLOAD_AGE_DAYS,
	buildContextObjectKey,
} from '../../object-storage/constants/build-context.constants';
import { OBJECT_CONTENT_TYPE } from '../../object-storage/constants/object-storage.constants';
import { ObjectStorageService } from '../../object-storage/services/object-storage.service';
import {
	GIT_WORKSPACE_LANES,
	SOURCE_ARCHIVE,
} from '../constants/git-fetch.constants';
import { GIT_SOURCE_LOG } from '../constants/git-source.constants';
import { GitWorkspaceLane } from '../enums/git-workspace-lane.enum';
import { GIT_SOURCE_ERRORS } from '../exceptions/git-source.exception';
import { ProcessFailedError } from '../exceptions/process-failed.exception';
import {
	type FetchedArchive,
	fetchedArchiveSchema,
} from '../schemas/source-archive.schema';
import type { SshArchiveSource } from '../types/git-fetch.types';
import { commitSubject } from '../utils/commit-subject.util';
import {
	checkOutCommit,
	checkOutSubmodules,
	fetchCommit,
} from '../utils/git-fetch.util';
import { createSourceArchive } from '../utils/source-archive.util';
import { GitLfsService } from './git-lfs.service';
import { GitWorkspaceService } from './git-workspace.service';

const REDIS_EXPIRY_SECONDS = 'EX';

type FetchContext = Pick<
	DeploymentStepContext,
	'signal' | 'interruption' | 'log'
>;

@Injectable()
export class GitSourceArchiveService {
	constructor(
		@InjectRedis() private readonly redis: Redis,
		private readonly locks: RedisLockProvider,
		private readonly storage: ObjectStorageService,
		private readonly workspaces: GitWorkspaceService,
		private readonly largeFiles: GitLfsService
	) {}

	async fetch(
		{ signal, interruption, log }: FetchContext,
		source: SshArchiveSource
	): Promise<FetchedArchive> {
		const stopped = AbortSignal.any([signal, interruption]);
		try {
			return await runWithAbortSignal(stopped, () =>
				this.once(source, async () => {
					await log([GIT_SOURCE_LOG.fetching(source.url, source.commit)]);
					return this.create(source, stopped);
				})
			);
		} catch (error) {
			stopped.throwIfAborted();
			throw error instanceof ProcessFailedError
				? GIT_SOURCE_ERRORS.fetchFailed(error)
				: error;
		}
	}

	private async once(
		source: SshArchiveSource,
		create: () => Promise<FetchedArchive>
	): Promise<FetchedArchive> {
		const { TIMEOUT_MILLISECONDS } =
			GIT_WORKSPACE_LANES[GitWorkspaceLane.ARCHIVE];
		const digest = sourceDigest(source);
		const key = `${SOURCE_ARCHIVE.KEY_PREFIX}:${digest}`;
		const known = await this.find(key, source.organizationId);
		if (known) return known;
		const lease = await this.locks.acquireWithin(
			`${SOURCE_ARCHIVE.LOCK_PREFIX}:${digest}`,
			SOURCE_ARCHIVE.LOCK_TTL_SECONDS,
			TIMEOUT_MILLISECONDS
		);
		if (!lease) throw GIT_SOURCE_ERRORS.fetchTimedOut(TIMEOUT_MILLISECONDS);
		return this.locks.holding(lease, async () => {
			const created = await this.find(key, source.organizationId);
			if (created) return created;
			const archive = await create();
			await this.redis.set(
				key,
				JSON.stringify(archive),
				REDIS_EXPIRY_SECONDS,
				SOURCE_ARCHIVE.TTL_SECONDS
			);
			return archive;
		});
	}

	private async find(
		key: string,
		organizationId: string
	): Promise<FetchedArchive | null> {
		const stored = await this.redis.get(key);
		if (!stored) return null;
		const archive = fetchedArchiveSchema.parse(JSON.parse(stored));
		const objectKey = buildContextObjectKey(organizationId, archive.hash);
		const present = await this.storage.existingObjects(
			[objectKey],
			addDays(new Date(), -BUILD_CONTEXT_REUPLOAD_AGE_DAYS)
		);
		return present.has(objectKey) ? archive : null;
	}

	private create(
		source: SshArchiveSource,
		stopped: AbortSignal
	): Promise<FetchedArchive> {
		return this.workspaces.use(
			GitWorkspaceLane.ARCHIVE,
			source,
			stopped,
			async (workspace) => {
				await fetchCommit(workspace, source);
				const message = await checkOutCommit(workspace, source.commit);
				if (source.submodules) await checkOutSubmodules(workspace);
				if (source.lfs) await this.largeFiles.download(workspace);
				const { path, hash, sizeBytes } = await createSourceArchive(workspace);
				await this.storage.putFile(
					buildContextObjectKey(source.organizationId, hash),
					{ path, sizeBytes },
					OBJECT_CONTENT_TYPE.SOURCE_ARCHIVE,
					workspace.signal
				);
				return { hash, subject: commitSubject(message) };
			}
		);
	}
}

function sourceDigest({
	organizationId,
	sshKeyId,
	url,
	commit,
	submodules,
	lfs,
}: SshArchiveSource): string {
	return sha256Hex(
		JSON.stringify([organizationId, sshKeyId, url, commit, submodules, lfs])
	);
}
