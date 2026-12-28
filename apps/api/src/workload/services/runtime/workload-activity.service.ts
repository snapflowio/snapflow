/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	ForeignKeyConstraintViolationException,
	RequestContext,
} from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { InjectRedis } from '@nestjs-modules/ioredis';
import Redis from 'ioredis';
import { chunks } from '../../../common/utils/array-chunks.util';
import { REDIS_LOCK } from '../../../infra/redis/constants/redis.constants';
import { RedisLockProvider } from '../../../infra/redis/providers/redis-lock.provider';
import {
	upsertWorkloadLastActivity,
	type WorkloadActivityUpdate,
} from '../../queries/workload-last-activity.query';

const REDIS_ACTIVITY_KEY = 'sandbox:activity';
const REDIS_SCORE_MINIMUM = '-inf';
const REDIS_SCORE_GREATER_THAN = 'GT';
const REDIS_WITH_SCORES = 'WITHSCORES';
const WORKLOAD_ACTIVITY_THROTTLE_SECONDS = 5;
const WORKLOAD_ACTIVITY_FLUSH_BATCH_SIZE = 1_000;
const WITH_SCORES_STRIDE = 2;
const REDIS_SET_OK = 'OK';

function activityThrottleKey(workloadId: string): string {
	return `sandbox:update-last-activity:${workloadId}`;
}

@Injectable()
export class WorkloadActivityService {
	private readonly logger = new Logger(WorkloadActivityService.name);

	constructor(
		@InjectRedis() private readonly redis: Redis,
		private readonly entityManager: EntityManager,
		private readonly redisLockProvider: RedisLockProvider
	) {}

	async updateLastActivityAtMany(
		workloadIds: readonly string[],
		lastActivityAt: Date
	): Promise<void> {
		if (workloadIds.length === 0) {
			return;
		}
		const claims = await this.redis
			.pipeline(
				workloadIds.map((workloadId) => [
					'set',
					activityThrottleKey(workloadId),
					REDIS_LOCK.claimValue,
					'EX',
					WORKLOAD_ACTIVITY_THROTTLE_SECONDS,
					'NX',
				])
			)
			.exec();
		if (!claims) {
			throw new Error('Activity claim pipeline was aborted');
		}
		const claimed = workloadIds.filter((_, index) => {
			const [error, reply] = claims[index] ?? [];
			if (error) throw error;
			return reply === REDIS_SET_OK;
		});
		if (claimed.length === 0) {
			return;
		}
		await this.redis.zadd(
			REDIS_ACTIVITY_KEY,
			REDIS_SCORE_GREATER_THAN,
			...claimed.flatMap((workloadId) => [lastActivityAt.getTime(), workloadId])
		);
	}

	async updateLastActivityAt(
		workloadId: string,
		lastActivityAt: Date
	): Promise<void> {
		const acquired = await this.redisLockProvider.claim(
			activityThrottleKey(workloadId),
			WORKLOAD_ACTIVITY_THROTTLE_SECONDS
		);
		if (!acquired) {
			return;
		}
		await this.redis.zadd(
			REDIS_ACTIVITY_KEY,
			REDIS_SCORE_GREATER_THAN,
			lastActivityAt.getTime(),
			workloadId
		);
	}

	async flushActivityToDb(): Promise<void> {
		await RequestContext.create(this.entityManager, () => this.flushActivity());
	}

	private async flushActivity(): Promise<void> {
		const entries = await this.takeActivityEntries(Date.now());
		if (entries.length === 0) {
			return;
		}

		const updates: WorkloadActivityUpdate[] = [];
		for (let i = 0; i < entries.length; i += WITH_SCORES_STRIDE) {
			updates.push({
				workloadId: entries[i],
				lastActivityAt: new Date(Number(entries[i + 1])),
			});
		}

		try {
			for (const batch of chunks(updates, WORKLOAD_ACTIVITY_FLUSH_BATCH_SIZE)) {
				await this.bulkUpsertActivity(batch);
			}
		} catch (error) {
			await this.restoreActivityEntries(updates);
			throw error;
		}

		this.logger.debug(
			`Flushed ${updates.length} activity timestamps to the database`
		);
	}

	private async takeActivityEntries(maxScore: number): Promise<string[]> {
		const results = await this.redis
			.multi()
			.zrangebyscore(
				REDIS_ACTIVITY_KEY,
				REDIS_SCORE_MINIMUM,
				maxScore,
				REDIS_WITH_SCORES
			)
			.zremrangebyscore(REDIS_ACTIVITY_KEY, REDIS_SCORE_MINIMUM, maxScore)
			.exec();
		if (!results) {
			throw new Error('Activity flush transaction was aborted');
		}
		const [[rangeError, entries], [removeError]] = results;
		if (rangeError) throw rangeError;
		if (removeError) throw removeError;
		return entries as string[];
	}

	private async restoreActivityEntries(
		updates: readonly WorkloadActivityUpdate[]
	): Promise<void> {
		await this.redis.zadd(
			REDIS_ACTIVITY_KEY,
			REDIS_SCORE_GREATER_THAN,
			...updates.flatMap(({ workloadId, lastActivityAt }) => [
				lastActivityAt.getTime(),
				workloadId,
			])
		);
	}

	private async bulkUpsertActivity(
		updates: WorkloadActivityUpdate[]
	): Promise<void> {
		try {
			await upsertWorkloadLastActivity(this.entityManager, updates);
			return;
		} catch (error) {
			if (!(error instanceof ForeignKeyConstraintViolationException)) {
				throw error;
			}
		}
		this.logger.warn(
			'Bulk upsert for activity timestamps failed with FK violation, falling back to individual upserts'
		);
		for (const update of updates) {
			await this.upsertSingleActivity(update);
		}
	}

	private async upsertSingleActivity(
		update: WorkloadActivityUpdate
	): Promise<void> {
		try {
			await upsertWorkloadLastActivity(this.entityManager, [update]);
		} catch (error) {
			if (!(error instanceof ForeignKeyConstraintViolationException)) {
				throw error;
			}
			this.logger.warn(
				`Skipping activity flush for workload ${update.workloadId} (deleted)`
			);
		}
	}
}
