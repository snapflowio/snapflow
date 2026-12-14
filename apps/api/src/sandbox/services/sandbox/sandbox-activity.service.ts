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
import { REDIS_LOCK } from '../../../infra/redis/constants/redis.constants';
import { RedisLockProvider } from '../../../infra/redis/providers/redis-lock.provider';
import { SandboxLastActivity } from '../../entities/sandbox-last-activity.entity';
import {
	type SandboxActivityUpdate,
	upsertSandboxLastActivity,
} from '../../queries/sandbox-last-activity.query';

const REDIS_ACTIVITY_KEY = 'sandbox:activity';
const REDIS_SCORE_MINIMUM = '-inf';
const REDIS_SCORE_GREATER_THAN = 'GT';
const REDIS_WITH_SCORES = 'WITHSCORES';
const FLUSH_LOCK_TTL_SECONDS = 30;
const FLUSH_LOCK_KEY = 'flush-activity-to-db-lock';
const SANDBOX_ACTIVITY_THROTTLE_SECONDS = 5;
const SANDBOX_ACTIVITY_FLUSH_BATCH_SIZE = 1_000;
const WITH_SCORES_STRIDE = 2;
const REDIS_SET_OK = 'OK';

function activityThrottleKey(sandboxId: string): string {
	return `sandbox:update-last-activity:${sandboxId}`;
}

@Injectable()
export class SandboxActivityService {
	private readonly logger = new Logger(SandboxActivityService.name);

	constructor(
		@InjectRedis() private readonly redis: Redis,
		private readonly entityManager: EntityManager,
		private readonly redisLockProvider: RedisLockProvider
	) {}

	async updateLastActivityAtMany(
		sandboxIds: readonly string[],
		lastActivityAt: Date
	): Promise<void> {
		if (sandboxIds.length === 0) {
			return;
		}
		const claims = await this.redis
			.pipeline(
				sandboxIds.map((sandboxId) => [
					'set',
					activityThrottleKey(sandboxId),
					REDIS_LOCK.claimValue,
					'EX',
					SANDBOX_ACTIVITY_THROTTLE_SECONDS,
					'NX',
				])
			)
			.exec();
		if (!claims) {
			throw new Error('Activity claim pipeline was aborted');
		}
		const claimed = sandboxIds.filter((_, index) => {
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
			...claimed.flatMap((sandboxId) => [lastActivityAt.getTime(), sandboxId])
		);
	}

	async updateLastActivityAt(
		sandboxId: string,
		lastActivityAt: Date
	): Promise<void> {
		const acquired = await this.redisLockProvider.claim(
			activityThrottleKey(sandboxId),
			SANDBOX_ACTIVITY_THROTTLE_SECONDS
		);
		if (!acquired) {
			return;
		}
		await this.redis.zadd(
			REDIS_ACTIVITY_KEY,
			REDIS_SCORE_GREATER_THAN,
			lastActivityAt.getTime(),
			sandboxId
		);
	}

	async getLastActivityAt(sandboxId: string): Promise<Date | null> {
		const score = await this.redis.zscore(REDIS_ACTIVITY_KEY, sandboxId);
		if (score !== null) {
			return new Date(Number(score));
		}

		const row = await this.entityManager.findOne(SandboxLastActivity, {
			sandbox: sandboxId,
		});

		return row?.lastActivityAt ?? null;
	}

	async flushActivityToDb(): Promise<void> {
		await RequestContext.create(this.entityManager, () =>
			this.flushActivityToDbInContext()
		);
	}

	private async flushActivityToDbInContext(): Promise<void> {
		await this.redisLockProvider.runExclusive(
			FLUSH_LOCK_KEY,
			FLUSH_LOCK_TTL_SECONDS,
			async () => {
				try {
					await this.flushActivity();
				} catch (error) {
					this.logger.error(
						'Error flushing activity timestamps to the database:',
						error
					);
				}
			}
		);
	}

	private async flushActivity(): Promise<void> {
		const entries = await this.takeActivityEntries(Date.now());
		if (entries.length === 0) {
			return;
		}

		const updates: SandboxActivityUpdate[] = [];
		for (let i = 0; i < entries.length; i += WITH_SCORES_STRIDE) {
			updates.push({
				sandboxId: entries[i],
				lastActivityAt: new Date(Number(entries[i + 1])),
			});
		}

		try {
			for (
				let offset = 0;
				offset < updates.length;
				offset += SANDBOX_ACTIVITY_FLUSH_BATCH_SIZE
			) {
				await this.bulkUpsertActivity(
					updates.slice(offset, offset + SANDBOX_ACTIVITY_FLUSH_BATCH_SIZE)
				);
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
		updates: readonly SandboxActivityUpdate[]
	): Promise<void> {
		await this.redis.zadd(
			REDIS_ACTIVITY_KEY,
			REDIS_SCORE_GREATER_THAN,
			...updates.flatMap(({ sandboxId, lastActivityAt }) => [
				lastActivityAt.getTime(),
				sandboxId,
			])
		);
	}

	private async bulkUpsertActivity(
		updates: SandboxActivityUpdate[]
	): Promise<void> {
		try {
			await upsertSandboxLastActivity(this.entityManager, updates);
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
		update: SandboxActivityUpdate
	): Promise<void> {
		try {
			await upsertSandboxLastActivity(this.entityManager, [update]);
		} catch (error) {
			if (!(error instanceof ForeignKeyConstraintViolationException)) {
				throw error;
			}
			this.logger.warn(
				`Skipping activity flush for sandbox ${update.sandboxId} (deleted)`
			);
		}
	}
}
