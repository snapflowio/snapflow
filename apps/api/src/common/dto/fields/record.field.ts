/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import * as z from 'zod';

const tooManyEntriesMessage = (maxEntries: number): string =>
	`Must have at most ${maxEntries} entries`;

export interface RecordLimits {
	readonly maxEntries: number;
	readonly maxKeyLength: number;
	readonly keyPattern?: RegExp;
}

export function boundedRecord<Value extends z.ZodType>(
	value: Value,
	{ maxEntries, maxKeyLength, keyPattern }: RecordLimits
) {
	const key = z.string().nonempty().max(maxKeyLength);
	return z
		.record(keyPattern === undefined ? key : key.regex(keyPattern), value)
		.refine((record) => Object.keys(record).length <= maxEntries, {
			error: tooManyEntriesMessage(maxEntries),
		});
}
