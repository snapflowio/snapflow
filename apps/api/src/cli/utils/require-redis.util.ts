/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Redis } from 'ioredis';
import { errorMessage } from '../../common/utils/error/error.util';
import { redisEnvironment } from '../../config/environment/namespaces/redis.environment';
import { readEnvironment } from '../../config/environment/utils/read-environment.util';
import { REDIS_ERROR_EVENT } from '../../infra/redis/constants/redis.constants';

const REDIS_CHECK_TIMEOUT_MILLISECONDS = 5_000;

export async function requireRedis(): Promise<void> {
	const { values } = readEnvironment(process.env, [redisEnvironment]);
	const redis = new Redis(values.REDIS_URL, {
		lazyConnect: true,
		retryStrategy: () => null,
		connectTimeout: REDIS_CHECK_TIMEOUT_MILLISECONDS,
		commandTimeout: REDIS_CHECK_TIMEOUT_MILLISECONDS,
	});
	let connectionError: unknown;
	redis.on(REDIS_ERROR_EVENT, (error) => {
		connectionError ??= error;
	});
	try {
		await redis.connect();
		await redis.ping();
	} catch (error) {
		throw new Error(
			`Redis at ${new URL(values.REDIS_URL).host} cannot be used: ${errorMessage(connectionError ?? error)}. Check REDIS_URL and that Redis is running, then try again.`,
			{ cause: error }
		);
	} finally {
		redis.disconnect();
	}
}
