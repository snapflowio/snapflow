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
import { Injectable, Logger } from '@nestjs/common';
import { InjectRedis } from '@nestjs-modules/ioredis';
import { Redis } from 'ioredis';
import { MILLISECONDS_PER_SECOND } from '../../../common/constants/time.constants';
import { runWithAbortSignal } from '../../../common/utils/concurrency/abort-scope.util';
import { errorMessage } from '../../../common/utils/error/error.util';
import { REDIS_LOCK } from '../constants/redis.constants';
import { RedisLeaseLostError } from '../exceptions/redis-lease-lost.exception';
import type { RedisLease } from '../types/redis-lease.types';

@Injectable()
export class RedisLockProvider {
	private readonly logger = new Logger(RedisLockProvider.name);

	constructor(@InjectRedis() private readonly redis: Redis) {}

	async acquire(
		key: string,
		ttlSeconds: number,
		timeoutMilliseconds?: number
	): Promise<RedisLease> {
		const lease = await this.acquireWithin(
			key,
			ttlSeconds,
			timeoutMilliseconds ?? Number.POSITIVE_INFINITY
		);
		if (!lease) {
			throw new Error(
				`Timed out after ${timeoutMilliseconds}ms waiting for lock '${key}'`
			);
		}
		return lease;
	}

	async acquireWithin(
		key: string,
		ttlSeconds: number,
		timeoutMilliseconds: number
	): Promise<RedisLease | null> {
		const deadline = Date.now() + timeoutMilliseconds;
		for (;;) {
			const lease = await this.tryAcquire(key, ttlSeconds);
			if (lease) return lease;
			if (Date.now() >= deadline) return null;
			await sleep(REDIS_LOCK.pollIntervalMilliseconds);
		}
	}

	async runExclusive<Result>(
		key: string,
		ttlSeconds: number,
		task: () => Promise<Result>
	): Promise<Result | undefined> {
		const lease = await this.tryAcquire(key, ttlSeconds);
		if (!lease) return undefined;
		return this.holding(lease, task);
	}

	async holding<Result>(
		lease: RedisLease,
		task: () => Promise<Result>
	): Promise<Result> {
		try {
			return await runWithAbortSignal(lease.signal, task);
		} finally {
			await lease.release();
		}
	}

	async claim(key: string, ttlSeconds: number): Promise<boolean> {
		const claimed = await this.redis.set(
			key,
			REDIS_LOCK.claimValue,
			'EX',
			ttlSeconds,
			'NX'
		);
		return claimed !== null;
	}

	async releaseClaim(key: string): Promise<void> {
		await this.redis.del(key);
	}

	private async tryAcquire(
		key: string,
		ttlSeconds: number
	): Promise<RedisLease | null> {
		const owner = randomUUID();
		const acquired = await this.redis.set(key, owner, 'EX', ttlSeconds, 'NX');
		if (acquired === null) return null;
		const ttlMilliseconds = ttlSeconds * MILLISECONDS_PER_SECOND;
		const lost = new AbortController();
		let released = false;
		let confirmedAt = Date.now();
		const renewal = setInterval(() => {
			const sentAt = Date.now();
			this.renew(key, owner, ttlMilliseconds)
				.then((renewed) => {
					if (renewed) {
						confirmedAt = sentAt;
						return;
					}
					loseLease();
				})
				.catch((error: unknown) => {
					this.logger.warn(
						`Renewing lock '${key}' failed: ${errorMessage(error)}`
					);
					if (Date.now() - confirmedAt >= ttlMilliseconds) loseLease();
				});
		}, ttlMilliseconds / REDIS_LOCK.renewalsPerTtl);
		renewal.unref();
		const loseLease = () => {
			clearInterval(renewal);
			if (released || lost.signal.aborted) return;
			const error = new RedisLeaseLostError(key);
			this.logger.warn(error.message);
			lost.abort(error);
		};
		return {
			signal: lost.signal,
			release: async () => {
				released = true;
				clearInterval(renewal);
				await this.redis.eval(REDIS_LOCK.releaseOwnedScript, 1, key, owner);
			},
		};
	}

	private async renew(
		key: string,
		owner: string,
		ttlMilliseconds: number
	): Promise<boolean> {
		const renewed = await this.redis.eval(
			REDIS_LOCK.renewOwnedScript,
			1,
			key,
			owner,
			ttlMilliseconds
		);
		return renewed !== 0;
	}
}
