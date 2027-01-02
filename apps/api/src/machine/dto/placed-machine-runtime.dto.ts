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
import { machineRuntimeFeatureSchema } from '../enums/machine-runtime-feature.enum';

export const placedMachineRuntimeSchema = contract(
	'PlacedMachineRuntime',
	z.object({
		containerIsolation: z.boolean().meta({
			description:
				'Whether the machine runs workloads as containers isolated by gVisor instead of virtual machines',
		}),
		features: z.array(machineRuntimeFeatureSchema).meta({
			description:
				'What the machine supports: pausing needs checkpoint and forking needs fork',
		}),
	})
);

export type PlacedMachineRuntimeDto = z.output<
	typeof placedMachineRuntimeSchema
>;
