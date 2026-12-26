/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { ContainerUlimit } from '@snapflow/api-client';
import * as z from 'zod';
import { parseWholeNumber, WHOLE_NUMBER_MESSAGE } from '#lib/utils/format.ts';

const ULIMIT_LABEL = {
	nofile: 'Open files',
	nproc: 'Processes',
	memlock: 'Locked memory',
	stack: 'Stack size',
	core: 'Core file size',
	cpu: 'CPU time',
	data: 'Data segment',
	fsize: 'File size',
	locks: 'File locks',
	msgqueue: 'Message queues',
	nice: 'Nice priority',
	rss: 'Resident memory',
	rtprio: 'Real-time priority',
	rttime: 'Real-time CPU time',
	sigpending: 'Pending signals',
	as: 'Address space',
} as const;

const DEFAULT_ULIMIT = { name: 'nofile', soft: '65535', hard: '65535' };
const UNLIMITED = '-1';

const limitText = z
	.string()
	.trim()
	.refine(
		(text) => text === UNLIMITED || parseWholeNumber(text) !== null,
		WHOLE_NUMBER_MESSAGE
	);

function limitRank(text: string): number {
	return text.trim() === UNLIMITED ? Number.POSITIVE_INFINITY : Number(text);
}

const ulimitRowSchema = z.object({
	name: z.string().min(1, 'Choose a limit'),
	soft: limitText,
	hard: limitText,
});

export type UlimitRow = z.output<typeof ulimitRowSchema>;

export const ulimitsFormSchema = z.object({
	ulimits: z.array(ulimitRowSchema).superRefine((rows, context) => {
		const names = new Set<string>();
		for (const [index, { name, soft, hard }] of rows.entries()) {
			if (names.has(name)) {
				context.addIssue({
					code: 'custom',
					path: [index, 'name'],
					message: 'This limit is already set',
				});
			}
			names.add(name);
			if (limitRank(soft) > limitRank(hard)) {
				context.addIssue({
					code: 'custom',
					path: [index, 'soft'],
					message: "The soft limit can't be above the hard limit",
				});
			}
		}
	}),
});

export function ulimitOptions(rows: readonly UlimitRow[]) {
	const labels: Readonly<Record<string, string>> = ULIMIT_LABEL;
	const names = new Set([
		...Object.keys(labels),
		...rows.map(({ name }) => name),
	]);
	return [...names].map((name) => ({
		value: name,
		label: name in labels ? `${labels[name]} (${name})` : name,
	}));
}

export function newUlimitRow(rows: readonly UlimitRow[]): UlimitRow {
	const used = new Set(rows.map(({ name }) => name));
	const name =
		Object.keys(ULIMIT_LABEL).find((candidate) => !used.has(candidate)) ?? '';
	return name === DEFAULT_ULIMIT.name
		? { ...DEFAULT_ULIMIT }
		: { name, soft: '', hard: '' };
}

export function ulimitRows(
	ulimits: readonly ContainerUlimit[] | null
): UlimitRow[] {
	return (ulimits ?? []).map(({ name, soft, hard }) => ({
		name,
		soft: String(soft),
		hard: String(hard),
	}));
}

export function ulimitsFromRows(
	rows: readonly UlimitRow[]
): ContainerUlimit[] | null {
	return rows.length > 0
		? rows.map(({ name, soft, hard }) => ({
				name,
				soft: Number(soft),
				hard: Number(hard),
			}))
		: null;
}
