/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { databaseEngineSchema } from '@snapflow/schemas/database/enums/database-engine.enum';
import * as z from 'zod';

export const volumeDatabaseDataSchema = contract(
	'VolumeDatabaseData',
	z.object({
		engine: databaseEngineSchema,
		image: z.string().meta({ description: 'Image that last ran on the data' }),
		version: z.string().nullable().meta({
			description:
				'Engine version that last ran on the data; null when the image does not report one',
		}),
	})
);

export type VolumeDatabaseData = z.output<typeof volumeDatabaseDataSchema>;
