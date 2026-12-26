/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Module } from '@nestjs/common';
import { BackupModule } from '../../backup/backup.module';
import { CronDispatchModule } from '../../infra/cron-dispatch/cron-dispatch.module';
import { ServiceBackupModule } from '../service-backup.module';
import { DatabaseImportSweepJob } from './jobs/database-import-sweep.job';
import { ServiceBackupDispatchJob } from './jobs/service-backup-dispatch.job';
import { ServiceBackupMaintenanceJob } from './jobs/service-backup-maintenance.job';

@Module({
	imports: [BackupModule, CronDispatchModule, ServiceBackupModule],
	providers: [
		DatabaseImportSweepJob,
		ServiceBackupDispatchJob,
		ServiceBackupMaintenanceJob,
	],
})
export class ServiceBackupSchedulerModule {}
