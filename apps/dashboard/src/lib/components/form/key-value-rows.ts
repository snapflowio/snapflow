/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { parseEnvFile } from '@snapflow/schemas/service/utils/env-file.util';
import * as z from 'zod';

const keyValueEntrySchema = z.object({
	key: z.string(),
	value: z.string(),
});

export type KeyValueEntry = z.infer<typeof keyValueEntrySchema>;

export interface KeyValueRow extends KeyValueEntry {
	id: string;
}

export type KeyValueRowProperty = keyof KeyValueEntry;

type CreateRowId = () => string;

const LINE_BREAK = /\r?\n/;
const SEPARATOR = '=';

export function emptyRow(createId: CreateRowId): KeyValueRow {
	return { id: createId(), key: '', value: '' };
}

function isFilled(row: KeyValueEntry): boolean {
	return Boolean(row.key.trim() || row.value);
}

export function filledRows<TRow extends KeyValueEntry>(
	rows: readonly TRow[]
): TRow[] {
	return rows.filter(isFilled);
}

export function sameFilledRows(
	left: readonly KeyValueEntry[],
	right: readonly KeyValueEntry[]
): boolean {
	const expected = filledRows(right);
	const actual = filledRows(left);
	return (
		actual.length === expected.length &&
		actual.every(
			({ key, value }, index) =>
				key === expected[index]?.key && value === expected[index].value
		)
	);
}

export function parseRows(value: string, createId: CreateRowId): KeyValueRow[] {
	return value
		.split(LINE_BREAK)
		.filter((line) => line.trim())
		.map((line) => {
			const separatorIndex = line.indexOf(SEPARATOR);
			return {
				id: createId(),
				key: (separatorIndex < 0 ? line : line.slice(0, separatorIndex)).trim(),
				value: separatorIndex < 0 ? '' : line.slice(separatorIndex + 1),
			};
		});
}

export function parseEnvRows(
	text: string,
	createId: CreateRowId
): KeyValueRow[] {
	return Array.from(parseEnvFile(text), ([key, value]) => ({
		id: createId(),
		key,
		value,
	}));
}

export function keyValueEntries(
	record: Readonly<Record<string, string>>
): KeyValueEntry[] {
	return Object.entries(record).map(([key, value]) => ({ key, value }));
}

export function keyValueRecord(
	rows: readonly KeyValueEntry[]
): Record<string, string> {
	return Object.fromEntries(
		filledRows(rows).map(({ key, value }) => [key.trim(), value])
	);
}

export function keyValueRowsSchema(duplicateLabel: string) {
	return z.array(keyValueEntrySchema).superRefine((rows, context) => {
		const keys = new Set<string>();
		for (const [index, row] of filledRows(rows).entries()) {
			const key = row.key.trim();
			if (!key) {
				context.addIssue({
					code: 'custom',
					message: `Row ${index + 1} needs a ${duplicateLabel}`,
				});
				continue;
			}
			if (keys.has(key)) {
				context.addIssue({
					code: 'custom',
					message: `Duplicate ${duplicateLabel}: ${key}`,
				});
			}
			keys.add(key);
		}
	});
}
