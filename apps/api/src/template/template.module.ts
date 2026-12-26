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
import { AuthModule } from '../auth/auth.module';
import { ComposeModule } from '../compose/compose.module';
import { DomainModule } from '../domain/domain.module';
import { EnvironmentModule } from '../environment/environment.module';
import { LocationModule } from '../location/location.module';
import { OrganizationModule } from '../organization/organization.module';
import { ProjectTransferModule } from '../project-transfer/project-transfer.module';
import { TemplateController } from './controllers/template.controller';
import { TemplateBookmark } from './entities/template-bookmark.entity';
import { TemplateBookmarkService } from './services/template-bookmark.service';
import { TemplateCatalogService } from './services/template-catalog.service';
import { TemplateDeployService } from './services/template-deploy.service';

@Module({
	imports: [
		MikroOrmModule.forFeature([TemplateBookmark]),
		AuthModule,
		ComposeModule,
		DomainModule,
		EnvironmentModule,
		OrganizationModule,
		ProjectTransferModule,
		LocationModule,
	],
	controllers: [TemplateController],
	providers: [
		TemplateBookmarkService,
		TemplateCatalogService,
		TemplateDeployService,
	],
})
export class TemplateModule {}
