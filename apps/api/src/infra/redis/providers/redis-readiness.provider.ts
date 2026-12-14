/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { InjectRedis } from '@nestjs-modules/ioredis';
import type Redis from 'ioredis';
import {
	REDIS_ERROR_EVENT,
	REDIS_READY_EVENT,
	REDIS_READY_STATUS,
	THROTTLER_REDIS_CONNECTION,
} from '../constants/redis.constants';

@Injectable()
export class RedisReadinessProvider implements OnModuleInit {
	private readonly logger = new Logger(RedisReadinessProvider.name);

	constructor(
		@InjectRedis() private readonly redis: Redis,
		@InjectRedis(THROTTLER_REDIS_CONNECTION) private readonly throttler: Redis
	) {}

	async onModuleInit(): Promise<void> {
		const connections = [this.redis, this.throttler];
		for (const connection of connections) {
			connection.on(REDIS_ERROR_EVENT, (error: Error) =>
				this.logger.warn(`Redis connection error: ${error.message}`)
			);
		}
		await Promise.all(connections.map(untilReady));
		this.logger.log('Redis connections are ready');
	}
}

function untilReady(connection: Redis): Promise<void> {
	if (connection.status === REDIS_READY_STATUS) return Promise.resolve();
	return new Promise((resolve) => {
		connection.once(REDIS_READY_EVENT, resolve);
	});
}
