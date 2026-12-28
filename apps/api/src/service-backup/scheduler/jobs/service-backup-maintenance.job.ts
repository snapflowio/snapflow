/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { BACKUP_MAINTENANCE_EXPRESSION } from '../../../backup/constants/backup.constants';
import { BackupMaintenanceService } from '../../../backup/services/backup-maintenance.service';
import { ScheduledJob } from '../../../common/decorators/scheduled-job.decorator';
import { NOTIFICATION_DASHBOARD_PATH } from '../../../notification-channel/constants/notification-channel.constants';
import { SERVICE_BACKUP_MAINTENANCE_JOB } from '../../constants/service-backup.constants';
import { ServiceBackup } from '../../entities/service-backup.entity';

@Injectable()
export class ServiceBackupMaintenanceJob {
	constructor(private readonly maintenance: BackupMaintenanceService) {}

	@ScheduledJob(BACKUP_MAINTENANCE_EXPRESSION, {
		name: SERVICE_BACKUP_MAINTENANCE_JOB,
	})
	maintain(): Promise<void> {
		return this.maintenance.run({
			entity: ServiceBackup,
			dashboardTab: NOTIFICATION_DASHBOARD_PATH.BACKUPS_TAB,
			label: ({ databaseName }: ServiceBackup) => databaseName,
		});
	}
}
