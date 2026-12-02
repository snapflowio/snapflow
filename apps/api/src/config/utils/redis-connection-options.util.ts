/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { RedisOptions } from 'ioredis';
import { fullJitterBackoffMilliseconds } from '../../common/utils/concurrency/full-jitter-backoff.util';
import {
	REDIS_MAXIMUM_RETRIES_PER_REQUEST,
	REDIS_RECONNECT_BACKOFF,
	REDIS_STALL_WINDOWS_PER_COMMAND,
	REDIS_TCP_KEEPALIVE_INITIAL_DELAY_MILLISECONDS,
} from '../constants/redis-connection.constants';

export function redisConnectionOptions(
	stallTimeoutMilliseconds: number
): RedisOptions {
	return {
		keepAlive: REDIS_TCP_KEEPALIVE_INITIAL_DELAY_MILLISECONDS,
		socketTimeout: stallTimeoutMilliseconds,
		commandTimeout: stallTimeoutMilliseconds * REDIS_STALL_WINDOWS_PER_COMMAND,
		maxRetriesPerRequest: REDIS_MAXIMUM_RETRIES_PER_REQUEST,
		enableOfflineQueue: false,
		retryStrategy: (attempt) =>
			fullJitterBackoffMilliseconds(attempt - 1, REDIS_RECONNECT_BACKOFF),
	};
}
