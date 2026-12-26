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
import { VolumeArchiveModule } from '../volume-archive.module';
import { VolumeArchiveDispatchJob } from './jobs/volume-archive-dispatch.job';
import { VolumeArchiveMaintenanceJob } from './jobs/volume-archive-maintenance.job';

@Module({
	imports: [BackupModule, CronDispatchModule, VolumeArchiveModule],
	providers: [VolumeArchiveDispatchJob, VolumeArchiveMaintenanceJob],
})
export class VolumeArchiveSchedulerModule {}
