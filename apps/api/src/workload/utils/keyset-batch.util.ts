/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type FilterQuery, QueryOrder } from '@mikro-orm/core';
import { SECONDS_PER_DAY } from '@snapflow/schemas/common/constants/time.constants';
import type Redis from 'ioredis';
import type { Workload } from '../entities/workload.entity';

const CURSOR_KEY_SUFFIX = ':sandbox-cursor';
const CURSOR_TTL_SECONDS = SECONDS_PER_DAY;

export const KEYSET_ORDER = { id: QueryOrder.ASC } as const;

export function workloadsAfterCursor(
	where: FilterQuery<Workload>,
	after: string | null
): FilterQuery<Workload> {
	return after === null ? where : { $and: [where, { id: { $gt: after } }] };
}

export async function pageAfterCursor<Row extends { id: string }>(
	redis: Redis,
	bucketKey: string,
	limit: number,
	fetch: (after: string | null) => Promise<Row[]>
): Promise<Row[]> {
	const cursorKey = `${bucketKey}${CURSOR_KEY_SUFFIX}`;
	const cursor = await redis.get(cursorKey);
	let page = await fetch(cursor);
	if (page.length === 0 && cursor) page = await fetch(null);
	const last = page.at(-1);
	if (last && page.length >= limit) {
		await redis.set(cursorKey, last.id, 'EX', CURSOR_TTL_SECONDS);
	} else {
		await redis.del(cursorKey);
	}
	return page;
}
