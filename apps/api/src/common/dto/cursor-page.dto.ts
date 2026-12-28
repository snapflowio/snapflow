/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';

export function cursorPageFields<Item extends z.ZodType>(item: Item) {
	return z.object({ items: z.array(item), nextCursor: z.string().nullable() });
}

export function cursorPage<Item extends z.ZodType>(id: string, item: Item) {
	return contract(id, cursorPageFields(item));
}

export type CursorPage<T> = z.output<
	ReturnType<typeof cursorPageFields<z.ZodType<T>>>
>;
