/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { repositoryEntryTypeSchema } from '@snapflow/schemas/service/enums/repository-entry-type.enum';
import * as z from 'zod';

export const repositoryContentsSchema = z.object({
	tree: z
		.object({
			entries: z.array(
				z.object({ path: z.string(), type: repositoryEntryTypeSchema })
			),
			truncated: z.boolean(),
		})
		.optional(),
	file: z
		.object({
			type: repositoryEntryTypeSchema,
			size: z.number(),
			content: z.base64().nullable(),
		})
		.optional(),
});

export type RepositoryContents = z.output<typeof repositoryContentsSchema>;
