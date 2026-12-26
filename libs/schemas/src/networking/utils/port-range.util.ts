/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { NETWORKING_INPUT_LIMITS } from '../constants/networking.constants';

const LIST_SEPARATOR = ',';
const RANGE_SEPARATOR = '-';
const PORT_PATTERN = /^\d+$/;

export type PortRange = Readonly<{ from: number; to: number }>;

export function parsePort(value: string): number {
	const trimmed = value.trim();
	const port = Number(trimmed);
	if (
		!PORT_PATTERN.test(trimmed) ||
		port < NETWORKING_INPUT_LIMITS.minimumPort ||
		port > NETWORKING_INPUT_LIMITS.maximumPort
	) {
		throw new Error(
			`${value} is not a port number from ${NETWORKING_INPUT_LIMITS.minimumPort} to ${NETWORKING_INPUT_LIMITS.maximumPort}`
		);
	}
	return port;
}

export function sortPortRanges(ranges: readonly PortRange[]): PortRange[] {
	return [...ranges].sort(
		(left, right) => left.from - right.from || left.to - right.to
	);
}

export function assertDistinctPortRanges(ranges: readonly PortRange[]): void {
	let previous: PortRange | undefined;
	for (const current of sortPortRanges(ranges)) {
		if (current.from > current.to) {
			throw new Error(
				`Port range ${current.from}-${current.to} starts after it ends`
			);
		}
		if (previous && current.from <= previous.to) {
			throw new Error(
				`Port ranges ${previous.from}-${previous.to} and ${current.from}-${current.to} overlap`
			);
		}
		previous = current;
	}
}

export function parsePortRanges(value: string): PortRange[] {
	const ranges = value
		.split(LIST_SEPARATOR)
		.map((entry) => entry.trim())
		.filter((entry) => entry.length > 0)
		.map((entry) => {
			const [from = '', to = from, ...rest] = entry.split(RANGE_SEPARATOR);
			if (rest.length > 0) {
				throw new Error(`${entry} is not a port or a port range`);
			}
			return { from: parsePort(from), to: parsePort(to) };
		});
	assertDistinctPortRanges(ranges);
	return sortPortRanges(ranges);
}

export function formatPortRanges(ranges: readonly PortRange[]): string {
	return ranges
		.map(({ from, to }) =>
			from === to ? `${from}` : `${from}${RANGE_SEPARATOR}${to}`
		)
		.join(LIST_SEPARATOR);
}

export function portInRanges(
	port: number,
	ranges: readonly PortRange[]
): boolean {
	return ranges.some(({ from, to }) => port >= from && port <= to);
}

export function uncoveredPortRanges(
	available: readonly PortRange[],
	required: readonly PortRange[]
): PortRange[] {
	const ordered = sortPortRanges(available);
	const missing: PortRange[] = [];
	for (const range of required) {
		let next = range.from;
		for (const candidate of ordered) {
			if (next > range.to) break;
			if (candidate.to < next) continue;
			if (candidate.from > next) {
				missing.push({
					from: next,
					to: Math.min(candidate.from - 1, range.to),
				});
			}
			next = Math.max(next, candidate.to + 1);
		}
		if (next <= range.to) missing.push({ from: next, to: range.to });
	}
	return missing;
}
