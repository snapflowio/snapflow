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
import {
	VOLUME_RETIREMENT_BACKUP,
	VolumeBackupJobName,
} from '../../constants/volume-backup.constants';
import { VolumeRetirementBackupManager } from '../../managers/volume-retirement-backup.manager';

@Injectable()
export class VolumeRetirementBackupJob {
	constructor(
		private readonly retirementBackups: VolumeRetirementBackupManager
	) {}

	@ScheduledJob(CronExpression.EVERY_30_SECONDS, {
		name: VolumeBackupJobName.BACK_UP_RETIRING,
		exclusive: { leaseSeconds: VOLUME_RETIREMENT_BACKUP.LOCK_TTL_SECONDS },
	})
	backUpRetiringVolumes(): Promise<void> {
		return this.retirementBackups.backUpRetiringVolumes();
	}
}
