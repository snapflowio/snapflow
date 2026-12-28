/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { serviceKindSchema } from '@snapflow/schemas/service/enums/service-kind.enum';
import { serviceRuntimeStateSchema } from '@snapflow/schemas/service/enums/service-runtime-state.enum';
import * as z from 'zod';

export const projectStatisticsSchema = contract(
	'ProjectStatistics',
	z.object({
		projects: z.int(),
		environments: z.int(),
		services: z
			.array(
				z.object({
					kind: serviceKindSchema,
					runtimeState: serviceRuntimeStateSchema,
					count: z.int(),
				})
			)
			.meta({
				description:
					'Number of services per kind and runtime state; combinations without services are left out',
			}),
		sandboxes: z.int().meta({
			description: 'Number of sandboxes in the environments of the projects',
		}),
		deployments: z.object({
			recent: z.int().meta({ description: 'Started in the last 7 days' }),
			previous: z
				.int()
				.meta({ description: 'Started in the 7 days before those' }),
		}),
	})
);

export type ProjectStatisticsDto = z.input<typeof projectStatisticsSchema>;
