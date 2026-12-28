/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { LogStream } from '@snapflow/schemas/log/enums/log-stream.enum';
import { LogLineAssembler } from '@snapflow/schemas/log/utils/log-lines.util';
import type { LogLineDto } from '../dto/log-line.dto';
import type { LogRecordEntry } from './log-chunk-codec.util';

export interface LogLineFilter {
	since: Date | null;
	search?: string;
}

export interface LogChunkOrigin {
	source: string;
	container: string;
	stream: LogStream;
}

export function* chunkLines(
	origin: LogChunkOrigin,
	records: readonly LogRecordEntry[]
): Generator<LogLineDto> {
	const assembler = new LogLineAssembler();
	for (const { time, ...record } of records) {
		yield* assembler.push({ ...origin, ...record, time: new Date(time) });
	}
	yield* assembler.unfinished();
}

export function latestMatchingLines(
	lines: Iterable<LogLineDto>,
	filter: LogLineFilter,
	limit: number
): LogLineDto[] {
	const latest: LogLineDto[] = [];
	for (const line of lines) {
		if (!matchesLogFilter(line, filter)) continue;
		latest.push(line);
		if (latest.length >= 2 * limit) latest.splice(0, limit);
	}
	return latest.slice(-limit);
}

function matchesLogFilter(line: LogLineDto, filter: LogLineFilter): boolean {
	if (filter.since && new Date(line.time) < filter.since) return false;
	return (
		!filter.search ||
		line.text.toLowerCase().includes(filter.search.toLowerCase())
	);
}
