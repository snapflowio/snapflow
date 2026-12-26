/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { LogLine } from '@snapflow/api-client';
import {
	compareLogLines,
	type LogRecordLine,
} from '@snapflow/schemas/log/utils/log-lines.util';

type ServiceLogLine = LogLine | LogRecordLine;

interface LogLineFilter {
	container?: string;
	search: string;
	since: Date | null;
}

export function mergeLogLines(
	stored: readonly LogLine[],
	live: readonly LogRecordLine[],
	{ container, search, since }: LogLineFilter
): ServiceLogLine[] {
	const known = new Set(stored.map(({ id }) => id));
	const oldest = stored.at(0)?.time ?? since?.toISOString();
	const term = search.toLowerCase();
	return [
		...stored,
		...live.filter(
			(line) =>
				(oldest === undefined || line.time > oldest) &&
				(!container || line.container === container) &&
				line.text.toLowerCase().includes(term) &&
				!known.has(line.id)
		),
	].sort(compareLogLines);
}
