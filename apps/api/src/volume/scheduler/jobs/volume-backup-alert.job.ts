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
	VOLUME_BACKUP_ALERT,
	VolumeBackupJobName,
} from '../../constants/volume-backup.constants';
import { VolumeBackupAlertManager } from '../../managers/volume-backup-alert.manager';

@Injectable()
export class VolumeBackupAlertJob {
	constructor(private readonly alerts: VolumeBackupAlertManager) {}

	@ScheduledJob(CronExpression.EVERY_5_MINUTES, {
		name: VolumeBackupJobName.ALERT,
		exclusive: { leaseSeconds: VOLUME_BACKUP_ALERT.LOCK_TTL_SECONDS },
	})
	alertFailingBackups(): Promise<void> {
		return this.alerts.alertFailingBackups();
	}
}
