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
import { serviceKindSchema } from '@snapflow/schemas/service/enums/service-kind.enum';
import * as z from 'zod';

export const serviceSummarySchema = contract(
	'ServiceSummary',
	z.object({
		id: z.string(),
		name: z.string(),
		appName: z.string(),
		kind: serviceKindSchema,
		icon: z.string().nullable(),
		databaseEngine: databaseEngineSchema.nullable().meta({
			description: 'Engine of a database service; null for other kinds',
		}),
		environmentId: z.string(),
		environmentName: z.string(),
		projectId: z.string(),
		projectName: z.string(),
	})
);
