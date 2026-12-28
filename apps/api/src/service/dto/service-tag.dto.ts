/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { uniqueItems } from '@snapflow/schemas/common/refinements/unique-items.refinement';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';

export const replaceServiceTagsSchema = contract(
	'ReplaceServiceTags',
	z.strictObject({
		tagIds: z.array(z.uuid()).check(uniqueItems).meta({
			description: 'Every tag of the service; replaces the current tags',
		}),
	})
);

export type ReplaceServiceTagsDto = z.output<typeof replaceServiceTagsSchema>;
