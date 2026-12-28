/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { Injectable } from '@nestjs/common';
import { InjectRedis } from '@nestjs-modules/ioredis';
import { Redis } from 'ioredis';
import { scopedAbortSignal } from '../../common/utils/concurrency/abort-scope.util';
import { REPOSITORY_BROWSE } from '../constants/git-fetch.constants';
import { GIT_SOURCE_ERRORS } from '../exceptions/git-source.exception';
import {
	type RepositoryBrowseRequest,
	repositoryBrowseOutcomeSchema,
} from '../schemas/repository-browse.schema';
import type { RepositoryContents } from '../schemas/repository-contents.schema';
import type { RemoteRepository } from '../types/git-fetch.types';
import { repositoryBrowseOutcomeKey } from '../utils/repository-browse-key.util';
import { RepositoryBrowseCache } from './repository-browse-cache.service';

const NO_RESULT_REASON = 'the result was not kept. Try again in a minute';

@Injectable()
export class RemoteRepositoryBrowseService {
	constructor(
		@InjectRedis() private readonly redis: Redis,
		private readonly cache: RepositoryBrowseCache
	) {}

	browse(
		repository: RemoteRepository,
		filePath?: string
	): Promise<RepositoryContents> {
		const subject = { ...repository, filePath };
		return this.cache.readThrough(subject, async () => {
			await this.request({
				...subject,
				id: randomUUID(),
				expiresAt: Date.now() + REPOSITORY_BROWSE.REQUEST_TIMEOUT_MILLISECONDS,
			});
			const contents = await this.cache.find(subject);
			if (!contents) throw GIT_SOURCE_ERRORS.browseFailed(NO_RESULT_REASON);
			return contents;
		});
	}

	private async request(request: RepositoryBrowseRequest): Promise<void> {
		const queued = JSON.stringify(request);
		await this.redis.zadd(
			REPOSITORY_BROWSE.QUEUE_KEY,
			request.expiresAt,
			queued
		);
		try {
			await this.outcome(request);
		} finally {
			await this.redis.zrem(REPOSITORY_BROWSE.QUEUE_KEY, queued);
		}
	}

	private async outcome(request: RepositoryBrowseRequest): Promise<void> {
		while (Date.now() < request.expiresAt) {
			const stored = await this.redis.get(repositoryBrowseOutcomeKey(request));
			if (stored) {
				const { failure } = repositoryBrowseOutcomeSchema.parse(
					JSON.parse(stored)
				);
				if (failure !== null) throw GIT_SOURCE_ERRORS.browseFailed(failure);
				return;
			}
			await sleep(REPOSITORY_BROWSE.OUTCOME_POLL_MILLISECONDS, undefined, {
				signal: scopedAbortSignal(),
			});
		}
		throw GIT_SOURCE_ERRORS.browseTimedOut();
	}
}
