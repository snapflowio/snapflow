/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import stripAnsi from 'strip-ansi';

export const LOG_LEVELS = ['error', 'warn', 'info'] as const;

export type LogLevel = (typeof LOG_LEVELS)[number];

export interface LogLine {
	number: number;
	text: string;
	level: LogLevel;
}

const ERROR_PATTERN = /\b(error|err|fatal|panic|failed|exception)\b/i;
const WARN_PATTERN = /\b(warn|warning|deprecated)\b/i;

export function logLevel(text: string): LogLevel {
	if (ERROR_PATTERN.test(text)) return 'error';
	if (WARN_PATTERN.test(text)) return 'warn';
	return 'info';
}

export function parseLogLines(lines: readonly string[]): LogLine[] {
	return lines.map((line, index) => {
		const text = stripAnsi(line);
		return { number: index + 1, text, level: logLevel(text) };
	});
}

export function filterLogLines(
	lines: readonly LogLine[],
	query: string,
	level: LogLevel | null
): LogLine[] {
	const needle = query.trim().toLowerCase();
	return lines.filter(
		(line) =>
			(level === null || line.level === level) &&
			line.text.toLowerCase().includes(needle)
	);
}

export function countLevels(
	lines: readonly LogLine[]
): Record<LogLevel, number> {
	const counts = { error: 0, warn: 0, info: 0 };
	for (const { level } of lines) counts[level] += 1;
	return counts;
}
