/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable, Logger } from '@nestjs/common';
import { InjectRedis } from '@nestjs-modules/ioredis';
import { Redis } from 'ioredis';
import { withScopedAbortSignal } from '../../common/utils/concurrency/abort-scope.util';
import { TrackedJobs } from '../../common/utils/concurrency/tracked-jobs.util';
import { errorMessage } from '../../common/utils/error/error.util';
import { RedisLockProvider } from '../../infra/redis/providers/redis-lock.provider';
import { REPOSITORY_BROWSE } from '../constants/git-fetch.constants';
import { GitWorkspaceLane } from '../enums/git-workspace-lane.enum';
import {
	type RepositoryBrowseOutcome,
	type RepositoryBrowseRequest,
	repositoryBrowseRequestSchema,
} from '../schemas/repository-browse.schema';
import { GitWorkspaceService } from '../services/git-workspace.service';
import { RepositoryBrowseCache } from '../services/repository-browse-cache.service';
import { fetchCommit } from '../utils/git-fetch.util';
import {
	repositoryBrowseClaimKey,
	repositoryBrowseOutcomeKey,
} from '../utils/repository-browse-key.util';
import { readRepository } from '../utils/repository-contents.util';

const REDIS_EXPIRY_SECONDS = 'EX';
const LOWEST_SCORE = '-inf';
const LAST_MEMBER = '-1';
const WITHOUT_WAITING = 0;
const WITHOUT_CONTENTS = ['--filter=blob:none'];

@Injectable()
export class RemoteRepositoryBrowseManager extends TrackedJobs {
	protected readonly logger = new Logger(RemoteRepositoryBrowseManager.name);

	constructor(
		@InjectRedis() private readonly redis: Redis,
		private readonly locks: RedisLockProvider,
		private readonly cache: RepositoryBrowseCache,
		private readonly workspaces: GitWorkspaceService
	) {
		super();
	}

	async startRequested(): Promise<void> {
		const { QUEUE_KEY, CLAIM_TTL_SECONDS } = REPOSITORY_BROWSE;
		await this.redis.zremrangebyscore(QUEUE_KEY, LOWEST_SCORE, Date.now());
		for (const queued of await this.redis.zrange(QUEUE_KEY, 0, LAST_MEMBER)) {
			const request = repositoryBrowseRequestSchema.parse(JSON.parse(queued));
			if (
				!this.workspaces.hasRoom(
					GitWorkspaceLane.BROWSE,
					request.organizationId
				)
			) {
				continue;
			}
			const claim = await this.locks.acquireWithin(
				repositoryBrowseClaimKey(request),
				CLAIM_TTL_SECONDS,
				WITHOUT_WAITING
			);
			if (!claim) continue;
			const job = this.locks
				.holding(claim, () => this.answer(request, queued))
				.catch((error: unknown) =>
					this.logger.warn(
						`Answering the repository request ${request.id} failed: ${errorMessage(error)}`
					)
				)
				.finally(() => this.activeJobs.delete(job));
			this.activeJobs.add(job);
		}
	}

	private async answer(
		request: RepositoryBrowseRequest,
		queued: string
	): Promise<void> {
		const signal = withScopedAbortSignal(
			AbortSignal.timeout(Math.max(request.expiresAt - Date.now(), 0))
		);
		const outcome = await this.read(request, signal).then(
			(): RepositoryBrowseOutcome => ({ failure: null }),
			(error: unknown): RepositoryBrowseOutcome => ({
				failure: errorMessage(error),
			})
		);
		if (signal.aborted) return;
		await this.redis.set(
			repositoryBrowseOutcomeKey(request),
			JSON.stringify(outcome),
			REDIS_EXPIRY_SECONDS,
			REPOSITORY_BROWSE.OUTCOME_TTL_SECONDS
		);
		await this.redis.zrem(REPOSITORY_BROWSE.QUEUE_KEY, queued);
	}

	private async read(
		request: RepositoryBrowseRequest,
		signal: AbortSignal
	): Promise<void> {
		const contents = await this.workspaces.use(
			GitWorkspaceLane.BROWSE,
			request,
			signal,
			async (workspace) => {
				await fetchCommit(workspace, request, WITHOUT_CONTENTS);
				return readRepository(workspace, request.commit, request.filePath);
			}
		);
		await this.cache.save(request, contents);
	}
}
