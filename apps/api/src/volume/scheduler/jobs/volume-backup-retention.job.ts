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
	VOLUME_BACKUP_RETENTION,
	VolumeBackupJobName,
} from '../../constants/volume-backup.constants';
import { VolumeBackupRetentionManager } from '../../managers/volume-backup-retention.manager';

@Injectable()
export class VolumeBackupRetentionJob {
	constructor(
		private readonly retentionManager: VolumeBackupRetentionManager
	) {}

	@ScheduledJob(CronExpression.EVERY_10_MINUTES, {
		name: VolumeBackupJobName.PRUNE,
		exclusive: { leaseSeconds: VOLUME_BACKUP_RETENTION.LOCK_TTL_SECONDS },
	})
	pruneVolumeBackups(): Promise<void> {
		return this.retentionManager.pruneVolumeBackups();
	}
}
