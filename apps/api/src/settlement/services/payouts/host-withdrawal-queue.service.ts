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
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import type { Redis } from 'ioredis';
import { RedisLockProvider } from '../../../infra/redis/providers/redis-lock.provider';
import { HOST_WITHDRAWAL_REQUEST } from '../../constants/host-payouts.constants';

const LOWEST_SCORE = '-inf';

function refusalKey(organizationId: string): string {
	return `${HOST_WITHDRAWAL_REQUEST.REFUSAL_KEY}:${organizationId}`;
}

@Injectable()
export class HostWithdrawalQueueService {
	constructor(
		@InjectRedis() private readonly redis: Redis,
		private readonly locks: RedisLockProvider
	) {}

	async add(organizationId: string): Promise<void> {
		await this.clearRefused(organizationId);
		await this.redis.zadd(
			HOST_WITHDRAWAL_REQUEST.QUEUE_KEY,
			'NX',
			Date.now(),
			organizationId
		);
	}

	async has(organizationId: string): Promise<boolean> {
		const requestedAt = await this.redis.zscore(
			HOST_WITHDRAWAL_REQUEST.QUEUE_KEY,
			organizationId
		);
		return requestedAt !== null;
	}

	oldest(): Promise<string[]> {
		return this.redis.zrange(
			HOST_WITHDRAWAL_REQUEST.QUEUE_KEY,
			0,
			String(HOST_WITHDRAWAL_REQUEST.BATCH_SIZE - 1)
		);
	}

	expired(): Promise<string[]> {
		return this.redis.zrangebyscore(
			HOST_WITHDRAWAL_REQUEST.QUEUE_KEY,
			LOWEST_SCORE,
			Date.now() -
				HOST_WITHDRAWAL_REQUEST.LIFETIME_SECONDS * MILLISECONDS_PER_SECOND
		);
	}

	async remove(organizationId: string): Promise<void> {
		await this.redis.zrem(HOST_WITHDRAWAL_REQUEST.QUEUE_KEY, organizationId);
	}

	markRefused(organizationId: string): Promise<void> {
		return this.locks.mark(
			refusalKey(organizationId),
			HOST_WITHDRAWAL_REQUEST.REFUSAL_SECONDS
		);
	}

	clearRefused(organizationId: string): Promise<void> {
		return this.locks.clearMark(refusalKey(organizationId));
	}

	wasRefused(organizationId: string): Promise<boolean> {
		return this.locks.isMarked(refusalKey(organizationId));
	}
}
