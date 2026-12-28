/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { BetterAuthOptions } from 'better-auth';
import type Redis from 'ioredis';
import { incrementInFixedWindow } from '../../../infra/redis/utils/redis-window-counter.util';

type SecondaryStorage = NonNullable<BetterAuthOptions['secondaryStorage']>;

const SECONDARY_STORAGE_KEY_PREFIX = 'snapflow:auth:';
const REDIS_EXPIRY_SECONDS = 'EX';

export function createRedisSecondaryStorage(redis: Redis): SecondaryStorage {
	const redisKey = (key: string) => `${SECONDARY_STORAGE_KEY_PREFIX}${key}`;

	return {
		get: (key) => redis.get(redisKey(key)),
		getAndDelete: (key) => redis.getdel(redisKey(key)),
		increment: (key, ttl) => incrementInFixedWindow(redis, redisKey(key), ttl),
		set: (key, value, ttl) =>
			ttl
				? redis.set(redisKey(key), value, REDIS_EXPIRY_SECONDS, ttl)
				: redis.set(redisKey(key), value),
		async delete(key) {
			await redis.del(redisKey(key));
		},
	};
}
