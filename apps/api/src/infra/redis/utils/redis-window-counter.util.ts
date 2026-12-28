/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { ChainableCommander, Redis } from 'ioredis';

const SET_EXPIRY_IF_ABSENT = 'NX';

async function incrementWithExpiry(
	redis: Redis,
	key: string,
	expire: (transaction: ChainableCommander) => ChainableCommander
): Promise<number> {
	const results = await expire(redis.multi().incr(key)).exec();
	if (!results) {
		throw new Error(`Redis aborted the window counter transaction for ${key}`);
	}
	for (const [error] of results) {
		if (error) throw error;
	}
	const [[, count]] = results;
	return Number(count);
}

export function incrementInFixedWindow(
	redis: Redis,
	key: string,
	windowSeconds: number
): Promise<number> {
	return incrementWithExpiry(redis, key, (transaction) =>
		transaction.expire(key, windowSeconds, SET_EXPIRY_IF_ABSENT)
	);
}

export function incrementInSlidingWindow(
	redis: Redis,
	key: string,
	windowSeconds: number
): Promise<number> {
	return incrementWithExpiry(redis, key, (transaction) =>
		transaction.expire(key, windowSeconds)
	);
}
