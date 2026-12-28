/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { semver } from '@snapflow/schemas/common/fields/string.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { machineUpdateDecisionReasonSchema } from '../enums/machine-update-decision-reason.enum';
import { machineMaintenanceWindowSchema } from './machine-host-settings.dto';

export const machineUpdateDecisionQuerySchema = z.strictObject({
	machineId: z.uuid(),
	releaseVersion: semver,
});

export type MachineUpdateDecisionQueryDto = z.output<
	typeof machineUpdateDecisionQuerySchema
>;

export const machineUpdateDecisionSchema = contract(
	'MachineUpdateDecision',
	z.object({
		updateNow: z.boolean().meta({
			description: 'Whether the machine may start a release update now',
		}),
		reason: machineUpdateDecisionReasonSchema.meta({
			description:
				'required: the release is older than the oldest that may take sandboxes, so the window is skipped; window_open: inside the window with a rollout slot free; outside_window: wait for the window; rollout_busy: other machines are updating, retry shortly; rollout_halted: the release failed on too many machines, wait for the next release',
		}),
		maintenanceWindow: machineMaintenanceWindowSchema.meta({
			description: 'The maintenance window in effect for the machine',
		}),
	})
);

export type MachineUpdateDecisionDto = z.input<
	typeof machineUpdateDecisionSchema
>;
