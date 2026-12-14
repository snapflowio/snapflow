/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	SortDirection,
	sortDirectionSchema,
} from '@snapflow/schemas/common/enums/sort-direction.enum';
import { cursorPageQueryShape } from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import * as z from 'zod';
import { SnapshotSortField } from '../enums/snapshot-sort-field.enum';

export const listSnapshotsQuerySchema = z.strictObject({
	...cursorPageQueryShape,
	name: z.string().optional().meta({
		description: 'Filter by partial name match',
		example: 'abc123',
	}),
	sort: z
		.enum(SnapshotSortField)
		.default(SnapshotSortField.LAST_USED_AT)
		.meta({ description: 'Field to sort by' }),
	order: sortDirectionSchema
		.default(SortDirection.DESC)
		.meta({ description: 'Direction to sort by' }),
});

export type ListSnapshotsQueryDto = z.output<typeof listSnapshotsQuerySchema>;
