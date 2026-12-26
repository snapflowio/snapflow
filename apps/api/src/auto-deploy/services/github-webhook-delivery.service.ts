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
import { Redis } from 'ioredis';
import { sha256Hex } from '../../common/utils/sha256.util';
import { WEBHOOK_DELIVERY } from '../constants/auto-deploy.constants';

const REDIS_EXPIRY_SECONDS = 'EX';
const REDIS_SET_IF_ABSENT = 'NX';
const DELIVERY_MARKER = '1';

@Injectable()
export class GithubWebhookDeliveryService {
	constructor(@InjectRedis() private readonly redis: Redis) {}

	identify(senderId: string, content: string | Buffer): string {
		return `${WEBHOOK_DELIVERY.KEY_PREFIX}:${senderId}:${sha256Hex(content)}`;
	}

	async once<Result>(
		delivery: string,
		subject: string,
		process: () => Promise<Result>,
		isHandled: (result: Result) => boolean
	): Promise<Result | null> {
		const key = `${delivery}:${subject}`;
		const claimed = await this.redis.set(
			key,
			DELIVERY_MARKER,
			REDIS_EXPIRY_SECONDS,
			WEBHOOK_DELIVERY.PROCESSING_SECONDS,
			REDIS_SET_IF_ABSENT
		);
		if (!claimed) return null;
		try {
			const result = await process();
			await (isHandled(result)
				? this.redis.expire(key, WEBHOOK_DELIVERY.REMEMBERED_SECONDS)
				: this.redis.del(key));
			return result;
		} catch (error) {
			await this.redis.del(key);
			throw error;
		}
	}
}
