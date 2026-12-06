/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import * as z from 'zod';
import { int64 } from '../../../common/dto/fields/number.field';
import {
	BYTES_FORMAT,
	DATA_KEY_PATTERN,
	NON_BLANK_PATTERN,
} from '../../constants/machine-contract.constants';

export const nonBlankString = z.string().regex(NON_BLANK_PATTERN);

export const dataKey = z.string().regex(DATA_KEY_PATTERN);

export const uint64 = int64.nonnegative();

export const bytes = z.base64().meta({ format: BYTES_FORMAT });

export function exactlyOneOf<Key extends string>(keys: readonly Key[]) {
	return (
		value: Partial<Record<Key, unknown>>,
		context: z.RefinementCtx
	): void => {
		if (keys.filter((key) => value[key] !== undefined).length !== 1) {
			context.addIssue({
				code: 'custom',
				message: `Exactly one of ${keys.join(', ')} must be set`,
			});
		}
	};
}

export function requireUnique<Item>(
	context: z.RefinementCtx,
	items: readonly Item[],
	key: (item: Item) => unknown,
	path: string
): void {
	if (new Set(items.map(key)).size !== items.length) {
		context.addIssue({
			code: 'custom',
			path: [path],
			message: 'Must not list an item twice',
		});
	}
}
