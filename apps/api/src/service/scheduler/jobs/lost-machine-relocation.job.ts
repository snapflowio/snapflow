/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { ScheduledJob } from '../../../common/decorators/scheduled-job.decorator';
import { LOST_MACHINE_RELOCATION } from '../../constants/service.constants';
import { LostMachineRelocationService } from '../../services/relocation/lost-machine-relocation.service';

@Injectable()
export class LostMachineRelocationJob {
	constructor(private readonly relocation: LostMachineRelocationService) {}

	@ScheduledJob(LOST_MACHINE_RELOCATION.EXPRESSION, {
		name: LOST_MACHINE_RELOCATION.JOB,
		exclusive: { leaseSeconds: LOST_MACHINE_RELOCATION.LOCK_TTL_SECONDS },
	})
	relocate(): Promise<void> {
		return this.relocation.relocateStranded();
	}
}
