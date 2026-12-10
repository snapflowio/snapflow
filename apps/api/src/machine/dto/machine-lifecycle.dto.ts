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
import { flag } from '../../common/dto/fields/boolean.field';

export const updateMachineSchedulingSchema = contract(
	'UpdateMachineScheduling',
	z.strictObject({
		unschedulable: flag(
			'Whether the machine is paused: it takes no new sandboxes, not even from its own organization'
		),
	})
);

export type UpdateMachineSchedulingDto = z.output<
	typeof updateMachineSchedulingSchema
>;

export const updateMachineDrainingSchema = contract(
	'UpdateMachineDraining',
	z.strictObject({
		draining: flag('Whether the machine should drain its existing workloads'),
	})
);

export type UpdateMachineDrainingDto = z.output<
	typeof updateMachineDrainingSchema
>;
