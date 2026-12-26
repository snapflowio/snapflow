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
import { BuildModule } from '../build/build.module';
import { DeploymentModule } from '../deployment/deployment.module';
import { DomainModule } from '../domain/domain.module';
import { EnvironmentModule } from '../environment/environment.module';
import { GitSourceModule } from '../git-source/git-source.module';
import { LocationModule } from '../location/location.module';
import { ObjectStorageModule } from '../object-storage/object-storage.module';
import { OrganizationModule } from '../organization/organization.module';
import { RegistryModule } from '../registry/registry.module';
import { ServiceModule } from '../service/service.module';
import { ApplicationController } from './controllers/application.controller';
import { ApplicationSourceController } from './controllers/application-source.controller';
import { Application } from './entities/application.entity';
import { ApplicationService } from './services/application.service';
import { ApplicationBuildService } from './services/application-build.service';
import { ApplicationDeploymentHandler } from './services/application-deployment.handler';
import { ApplicationDropService } from './services/application-drop.service';
import { ApplicationDuplicator } from './services/application-duplicator.service';
import { ApplicationPresenter } from './services/application-presenter.service';
import { ApplicationRegistryService } from './services/application-registry.service';
import { ApplicationSourceService } from './services/application-source.service';
import { ApplicationSourceEditor } from './services/application-source-editor.service';
import { ApplicationVariableService } from './services/application-variable.service';

@Module({
	imports: [
		MikroOrmModule.forFeature([Application]),
		AuthModule,
		BuildModule,
		DeploymentModule,
		DomainModule,
		EnvironmentModule,
		GitSourceModule,
		ObjectStorageModule,
		OrganizationModule,
		RegistryModule,
		ServiceModule,
		LocationModule,
	],
	controllers: [ApplicationController, ApplicationSourceController],
	providers: [
		ApplicationBuildService,
		ApplicationDeploymentHandler,
		ApplicationDropService,
		ApplicationDuplicator,
		ApplicationPresenter,
		ApplicationRegistryService,
		ApplicationService,
		ApplicationSourceEditor,
		ApplicationSourceService,
		ApplicationVariableService,
	],
	exports: [
		ApplicationBuildService,
		ApplicationService,
		ApplicationSourceEditor,
	],
})
export class ApplicationModule {}
