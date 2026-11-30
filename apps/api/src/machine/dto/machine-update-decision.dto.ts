/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import { MachineUpdateDecisionReason } from '../enums/machine-update-decision-reason.enum';
import { MachineMaintenanceWindowDto } from './machine-host-settings.dto';

@ApiSchema({ name: 'MachineUpdateDecision' })
export class MachineUpdateDecisionDto {
	@ApiProperty({
		description: 'Whether the machine may start a release update now',
	})
	updateNow: boolean;

	@ApiProperty({
		enum: MachineUpdateDecisionReason,
		enumName: 'MachineUpdateDecisionReason',
		description:
			'required: the release is older than the oldest that may take sandboxes, so the window is skipped; window_open: inside the window with a rollout slot free; outside_window: wait for the window; rollout_busy: other machines are updating, retry shortly',
	})
	reason: MachineUpdateDecisionReason;

	@ApiProperty({
		type: MachineMaintenanceWindowDto,
		description: 'The maintenance window in effect for the machine',
	})
	maintenanceWindow: MachineMaintenanceWindowDto;
}
