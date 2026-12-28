/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Module } from '@nestjs/common';
import { ApplicationModule } from '../application/application.module';
import { AuthModule } from '../auth/auth.module';
import { ComposeModule } from '../compose/compose.module';
import { DatabaseModule } from '../database/database.module';
import { DomainModule } from '../domain/domain.module';
import { EnvironmentModule } from '../environment/environment.module';
import { LocationModule } from '../location/location.module';
import { OrganizationModule } from '../organization/organization.module';
import { ProjectModule } from '../project/project.module';
import { ServiceModule } from '../service/service.module';
import { TagModule } from '../tag/tag.module';
import { ProjectTransferController } from './controllers/project-transfer.controller';
import { ApplicationTransferService } from './services/application-transfer.service';
import { ComposeTransferService } from './services/compose-transfer.service';
import { DatabaseTransferService } from './services/database-transfer.service';
import { ProjectExportService } from './services/project-export.service';
import { ProjectImportService } from './services/project-import.service';
import { ServiceBundleWriter } from './services/service-bundle-writer.service';
import { ServiceResourceTransferService } from './services/service-resource-transfer.service';

@Module({
	imports: [
		ApplicationModule,
		AuthModule,
		ComposeModule,
		DatabaseModule,
		DomainModule,
		EnvironmentModule,
		LocationModule,
		OrganizationModule,
		ProjectModule,
		ServiceModule,
		TagModule,
	],
	controllers: [ProjectTransferController],
	providers: [
		ApplicationTransferService,
		ComposeTransferService,
		DatabaseTransferService,
		ProjectExportService,
		ProjectImportService,
		ServiceBundleWriter,
		ServiceResourceTransferService,
	],
	exports: [ServiceBundleWriter],
})
export class ProjectTransferModule {}
