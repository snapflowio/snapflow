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
import { EnvironmentModule } from '../environment/environment.module';
import { LocationModule } from '../location/location.module';
import { OrganizationModule } from '../organization/organization.module';
import { ServiceModule } from '../service/service.module';
import { ProjectController } from './controllers/project.controller';
import { Project } from './entities/project.entity';
import { ProjectTag } from './entities/project-tag.entity';
import { ProjectService } from './services/project.service';
import { ProjectDuplicationService } from './services/project-duplication.service';
import { ProjectStatisticsService } from './services/project-statistics.service';

@Module({
	imports: [
		MikroOrmModule.forFeature([Project, ProjectTag]),
		AuthModule,
		LocationModule,
		OrganizationModule,
		EnvironmentModule,
		ServiceModule,
	],
	controllers: [ProjectController],
	providers: [
		ProjectDuplicationService,
		ProjectService,
		ProjectStatisticsService,
	],
	exports: [ProjectService],
})
export class ProjectModule {}
