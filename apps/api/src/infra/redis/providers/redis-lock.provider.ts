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
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import { Redis } from 'ioredis';
import {
	runWithAbortSignal,
	scopedAbortSignal,
} from '../../../common/utils/concurrency/abort-scope.util';
import { fullJitterBackoffMilliseconds } from '../../../common/utils/concurrency/full-jitter-backoff.util';
import { errorMessage } from '../../../common/utils/error/error.util';
import {
	REDIS_LOCK,
	REDIS_READY_EVENT,
	REDIS_READY_STATUS,
	REDIS_SCRIPT,
} from '../constants/redis.constants';
import { RedisLeaseLostError } from '../exceptions/redis-lease-lost.exception';
import type { RedisLease } from '../types/redis-lease.types';
import { isRedisUnavailableError } from '../utils/redis-unavailable.util';

@Injectable()
export class RedisLockProvider {
	private readonly logger = new Logger(RedisLockProvider.name);
	private readyAgain: Promise<void> | undefined;

	constructor(@InjectRedis() private readonly redis: Redis) {}

	async acquire(
		key: string,
		ttlSeconds: number,
		timeoutMilliseconds: number
	): Promise<RedisLease> {
		const lease = await this.acquireWithin(
			key,
			ttlSeconds,
			timeoutMilliseconds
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
		for (let attempt = 0; ; attempt += 1) {
			const lease = await this.tryAcquire(key, ttlSeconds);
			if (lease) return lease;
			const remaining = deadline - Date.now();
			if (remaining <= 0) return null;
			await sleep(
				Math.min(
					remaining,
					fullJitterBackoffMilliseconds(attempt, REDIS_LOCK.pollBackoff)
				),
				undefined,
				{ signal: scopedAbortSignal() }
			);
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

	async mark(key: string, ttlSeconds: number): Promise<void> {
		await this.redis.set(key, REDIS_LOCK.claimValue, 'EX', ttlSeconds);
	}

	async clearMark(key: string): Promise<void> {
		await this.redis.del(key);
	}

	async isMarked(key: string): Promise<boolean> {
		return (await this.redis.exists(key)) > 0;
	}

	private async tryAcquire(
		key: string,
		ttlSeconds: number
	): Promise<RedisLease | null> {
		const owner = randomUUID();
		const ttlMilliseconds = ttlSeconds * MILLISECONDS_PER_SECOND;
		const sent = this.redis.status === REDIS_READY_STATUS;
		const expiresAt = Date.now() + ttlMilliseconds;
		let acquired: string | null;
		try {
			acquired = await this.redis.set(key, owner, 'EX', ttlSeconds, 'NX');
		} catch (error: unknown) {
			if (sent) void this.releaseAbandoned(key, owner, expiresAt);
			throw error;
		}
		if (acquired === null) return null;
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
				try {
					await this.redis.eval(REDIS_SCRIPT.deleteIfEquals, 1, key, owner);
				} catch (error: unknown) {
					this.logger.warn(
						`Releasing lock '${key}' failed: ${errorMessage(error)}`
					);
					if (isRedisUnavailableError(error)) {
						void this.releaseAbandoned(
							key,
							owner,
							confirmedAt + ttlMilliseconds
						);
					}
				}
			},
		};
	}

	private async releaseAbandoned(
		key: string,
		owner: string,
		expiresAt: number
	): Promise<void> {
		for (let attempt = 0; Date.now() < expiresAt; attempt += 1) {
			try {
				await this.redis.eval(REDIS_SCRIPT.deleteIfEquals, 1, key, owner);
				return;
			} catch (error: unknown) {
				this.logger.warn(
					`Releasing abandoned lock attempt '${key}' failed: ${errorMessage(error)}`
				);
				if (!isRedisUnavailableError(error)) return;
			}
			if (this.redis.status !== REDIS_READY_STATUS) await this.nextReady();
			await sleep(
				fullJitterBackoffMilliseconds(attempt, REDIS_LOCK.pollBackoff)
			);
		}
	}

	private nextReady(): Promise<void> {
		this.readyAgain ??= new Promise((resolve) => {
			this.redis.once(REDIS_READY_EVENT, () => {
				this.readyAgain = undefined;
				resolve();
			});
		});
		return this.readyAgain;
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
