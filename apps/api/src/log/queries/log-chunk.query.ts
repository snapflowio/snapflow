/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { FilterQuery } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import { LogChunk } from '../entities/log-chunk.entity';
import type { LogSource } from '../types/log-source.types';

const NEXT_LOG_SEQUENCE_SQL = `SELECT COALESCE(MAX("seqTo"), 0) + 1 AS next
	FROM log_chunk WHERE "sourceKind" = ? AND "sourceId" = ?`;

export interface LogChunkCursor {
	seqTo: number;
	id: string;
}

export interface LogChunkPageFilter {
	source: LogSource;
	container?: string;
	since: Date | null;
	before?: LogChunkCursor;
	limit: number;
}

export function logChunkPage(
	manager: EntityManager,
	filter: LogChunkPageFilter
): Promise<LogChunk[]> {
	const { source, container, since, before, limit } = filter;
	const where: FilterQuery<LogChunk> = {
		sourceKind: source.kind,
		sourceId: source.id,
		...(container ? { container } : {}),
		...(since ? { lastAt: { $gte: since } } : {}),
		...(before
			? {
					$or: [
						{ seqTo: { $lt: before.seqTo } },
						{ seqTo: before.seqTo, id: { $lt: before.id } },
					],
				}
			: {}),
	};
	return manager.find(LogChunk, where, {
		orderBy: [{ seqTo: 'desc' }, { id: 'desc' }],
		limit,
	});
}

export async function nextLogSequence(
	manager: EntityManager,
	source: LogSource
): Promise<number> {
	const rows = await manager.execute<{ next: string | number }[]>(
		NEXT_LOG_SEQUENCE_SQL,
		[source.kind, source.id]
	);
	return Number(rows[0]?.next ?? 1);
}
