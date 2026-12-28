/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { CronExpression } from '@nestjs/schedule';
import { ScheduledJob } from '../../../common/decorators/scheduled-job.decorator';
import { MACHINE_REVOCATION_RESTORE } from '../../constants/machine.constants';
import { MachineRevocationRestoreService } from '../../services/machine-revocation-restore.service';

@Injectable()
export class MachineRevocationRestoreJob {
	constructor(private readonly restores: MachineRevocationRestoreService) {}

	@ScheduledJob(CronExpression.EVERY_MINUTE, {
		name: MACHINE_REVOCATION_RESTORE.JOB_NAME,
		exclusive: { leaseSeconds: MACHINE_REVOCATION_RESTORE.LOCK_TTL_SECONDS },
	})
	restoreCancelledRevocations(): Promise<void> {
		return this.restores.restoreCancelled();
	}
}
