/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';
import { BackupModule } from '../backup/backup.module';
import { DeploymentModule } from '../deployment/deployment.module';
import { OrganizationModule } from '../organization/organization.module';
import { ServiceModule } from '../service/service.module';
import { WorkloadModule } from '../workload/workload.module';
import { VolumeArchiveController } from './controllers/volume-archive.controller';
import { VolumeRestoreController } from './controllers/volume-restore.controller';
import { VolumeArchive } from './entities/volume-archive.entity';
import { VolumeArchiveRunFinishedListener } from './managers/volume-archive-run-finished.listener';
import { VolumeArchiveServiceDeletingListener } from './managers/volume-archive-service-deleting.listener';
import { VolumeArchiveService } from './services/volume-archive.service';
import { VolumeArchiveNotifier } from './services/volume-archive-notifier.service';
import { VolumeArchiveRunService } from './services/volume-archive-run.service';
import { VolumeRestoreService } from './services/volume-restore.service';

@Module({
	imports: [
		MikroOrmModule.forFeature([VolumeArchive]),
		BackupModule,
		DeploymentModule,
		OrganizationModule,
		ServiceModule,
		WorkloadModule,
	],
	controllers: [VolumeArchiveController, VolumeRestoreController],
	providers: [
		VolumeArchiveNotifier,
		VolumeArchiveRunFinishedListener,
		VolumeArchiveRunService,
		VolumeArchiveService,
		VolumeArchiveServiceDeletingListener,
		VolumeRestoreService,
	],
	exports: [VolumeArchiveRunService],
})
export class VolumeArchiveModule {}
