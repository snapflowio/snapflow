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
import { positiveInteger } from '../../../common/dto/fields/number.field';

export const workloadSecretsSchema = contract(
	'WorkloadSecrets',
	z.object({
		workloadId: z.uuid(),
		assignmentGeneration: positiveInteger,
		specGeneration: positiveInteger,
		env: z.record(z.string(), z.string()),
		managed: z.boolean().meta({
			description:
				'Whether any value is a secret; otherwise the values are ordinary variables and the host may keep them with the workload',
		}),
	})
);

export type WorkloadSecrets = z.input<typeof workloadSecretsSchema>;
