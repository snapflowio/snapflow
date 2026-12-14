/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import type { RedisOptions } from 'ioredis';
import { REDIS_RECONNECT_BACKOFF } from '../../../config/constants/redis-connection.constants';

export const THROTTLER_REDIS_CONNECTION = 'throttler';
export const THROTTLER_REDIS_DATABASE = 1;

export const REDIS_SCRIPT = {
	deleteIfEquals: `
if redis.call("get", KEYS[1]) == ARGV[1] then
	return redis.call("del", KEYS[1])
end
return 0
`,
} as const;

export const REDIS_LOCK = {
	pollBackoff: { baseMilliseconds: 50, capMilliseconds: 1_000 },
	claimValue: '1',
	renewalsPerTtl: 3,
	renewOwnedScript: `
if redis.call("get", KEYS[1]) == ARGV[1] then
	return redis.call("pexpire", KEYS[1], ARGV[2])
end
return 0
`,
} as const;

export const REDIS_SUBSCRIBER_OPTIONS = {
	enableReadyCheck: false,
	enableOfflineQueue: true,
	commandTimeout: undefined,
	socketTimeout: undefined,
	maxRetriesPerRequest: null,
} as const satisfies RedisOptions;

export const REDIS_FAN_OUT_OPTIONS = {
	enableOfflineQueue: true,
} as const satisfies RedisOptions;

export const REDIS_UNAVAILABLE_RETRY_AFTER_SECONDS = Math.ceil(
	REDIS_RECONNECT_BACKOFF.capMilliseconds / MILLISECONDS_PER_SECOND
);

export const REDIS_ERROR_EVENT = 'error';
export const REDIS_READY_EVENT = 'ready';
export const REDIS_READY_STATUS = 'ready';
