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
import { DestinationModule } from '../destination/destination.module';
import { OrganizationModule } from '../organization/organization.module';
import { DestinationFileController } from './controllers/destination-file.controller';
import { BackupPurge } from './entities/backup-purge.entity';
import { BackupFileService } from './services/backup-file.service';
import { BackupMaintenanceService } from './services/backup-maintenance.service';
import { BackupPurgeService } from './services/backup-purge.service';

@Module({
	imports: [
		MikroOrmModule.forFeature([BackupPurge]),
		DestinationModule,
		OrganizationModule,
	],
	controllers: [DestinationFileController],
	providers: [BackupFileService, BackupMaintenanceService, BackupPurgeService],
	exports: [BackupFileService, BackupMaintenanceService, BackupPurgeService],
})
export class BackupModule {}
