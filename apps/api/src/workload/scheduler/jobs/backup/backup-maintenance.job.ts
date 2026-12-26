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
import { ScheduledJob } from '../../../../common/decorators/scheduled-job.decorator';
import {
	BACKUP_MAINTENANCE_LOCK_TTL_SECONDS,
	BackupJobName,
} from '../../../constants/workload-backup.constants';
import { BackupMaintenanceManager } from '../../../managers/backup/backup-maintenance.manager';

@Injectable()
export class BackupMaintenanceJob {
	constructor(
		private readonly backupMaintenanceManager: BackupMaintenanceManager
	) {}

	@ScheduledJob(CronExpression.EVERY_10_MINUTES, {
		name: BackupJobName.CHECK_STALE,
		exclusive: { leaseSeconds: BACKUP_MAINTENANCE_LOCK_TTL_SECONDS },
	})
	checkStaleInProgressBackups(): Promise<void> {
		return this.backupMaintenanceManager.checkStaleInProgressBackups();
	}

	@ScheduledJob(CronExpression.EVERY_10_MINUTES, {
		name: BackupJobName.RETRY_ERRORED,
		exclusive: { leaseSeconds: BACKUP_MAINTENANCE_LOCK_TTL_SECONDS },
	})
	retryErroredBackups(): Promise<void> {
		return this.backupMaintenanceManager.retryErroredBackups();
	}

	@ScheduledJob(CronExpression.EVERY_10_MINUTES, {
		name: BackupJobName.DELETE_DESTROYED_REPOSITORIES,
		exclusive: { leaseSeconds: BACKUP_MAINTENANCE_LOCK_TTL_SECONDS },
	})
	deleteDestroyedBackupRepositories(): Promise<void> {
		return this.backupMaintenanceManager.deleteDestroyedBackupRepositories();
	}
}
