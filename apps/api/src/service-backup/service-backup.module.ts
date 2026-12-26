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
import { DatabaseModule } from '../database/database.module';
import { DeploymentModule } from '../deployment/deployment.module';
import { ObjectStorageModule } from '../object-storage/object-storage.module';
import { OrganizationModule } from '../organization/organization.module';
import { ServiceModule } from '../service/service.module';
import { WorkloadModule } from '../workload/workload.module';
import { ComposeDatabaseController } from './controllers/compose-database.controller';
import { DatabaseRestoreController } from './controllers/database-restore.controller';
import { ServiceBackupController } from './controllers/service-backup.controller';
import { ServiceBackup } from './entities/service-backup.entity';
import { ServiceBackupRunFinishedListener } from './managers/service-backup-run-finished.listener';
import { ServiceBackupServiceDeletingListener } from './managers/service-backup-service-deleting.listener';
import { ServiceBackupServiceDuplicatedListener } from './managers/service-backup-service-duplicated.listener';
import { ComposeDatabaseTargetProvider } from './services/compose-database-target.provider';
import { DatabaseImportService } from './services/database-import.service';
import { DatabaseRestoreService } from './services/database-restore.service';
import { DatabaseTargetService } from './services/database-target.service';
import { ManagedDatabaseTargetProvider } from './services/managed-database-target.provider';
import { ServiceBackupService } from './services/service-backup.service';
import { ServiceBackupNotifier } from './services/service-backup-notifier.service';
import { ServiceBackupRunService } from './services/service-backup-run.service';

@Module({
	imports: [
		MikroOrmModule.forFeature([ServiceBackup]),
		BackupModule,
		DatabaseModule,
		DeploymentModule,
		ObjectStorageModule,
		OrganizationModule,
		ServiceModule,
		WorkloadModule,
	],
	controllers: [
		ComposeDatabaseController,
		DatabaseRestoreController,
		ServiceBackupController,
	],
	providers: [
		ComposeDatabaseTargetProvider,
		DatabaseImportService,
		DatabaseRestoreService,
		DatabaseTargetService,
		ManagedDatabaseTargetProvider,
		ServiceBackupNotifier,
		ServiceBackupRunFinishedListener,
		ServiceBackupRunService,
		ServiceBackupService,
		ServiceBackupServiceDeletingListener,
		ServiceBackupServiceDuplicatedListener,
	],
	exports: [DatabaseImportService, ServiceBackupRunService],
})
export class ServiceBackupModule {}
