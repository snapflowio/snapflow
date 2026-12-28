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
import { EnvironmentModule } from '../environment/environment.module';
import { GitProviderModule } from '../git-provider/git-provider.module';
import { GitSourceModule } from '../git-source/git-source.module';
import { LocationModule } from '../location/location.module';
import { MachineJobModule } from '../machine-job/machine-job.module';
import { OrganizationModule } from '../organization/organization.module';
import { RegistryModule } from '../registry/registry.module';
import { ServiceModule } from '../service/service.module';
import { ComposeController } from './controllers/compose.controller';
import { ComposeSourceController } from './controllers/compose-source.controller';
import { Compose } from './entities/compose.entity';
import { ComposeService } from './services/compose.service';
import { ComposeDeploymentHandler } from './services/compose-deployment.handler';
import { ComposeDuplicator } from './services/compose-duplicator.service';
import { ComposeFileCipher } from './services/compose-file-cipher.service';
import { ComposeImageService } from './services/compose-image.service';
import { ComposeInspectionService } from './services/compose-inspection.service';
import { ComposePreparationProjector } from './services/compose-preparation.projector';
import { ComposePreparationService } from './services/compose-preparation.service';
import { ComposePresenter } from './services/compose-presenter.service';
import { ComposeProjectStore } from './services/compose-project-store.service';
import { ComposeReleaseService } from './services/compose-release.service';
import { ComposeSourceService } from './services/compose-source.service';
import { ComposeSourceEditor } from './services/compose-source-editor.service';

@Module({
	imports: [
		MikroOrmModule.forFeature([Compose]),
		AuthModule,
		BuildModule,
		DeploymentModule,
		EnvironmentModule,
		GitProviderModule,
		GitSourceModule,
		MachineJobModule,
		OrganizationModule,
		RegistryModule,
		ServiceModule,
		LocationModule,
	],
	controllers: [ComposeController, ComposeSourceController],
	providers: [
		ComposeDeploymentHandler,
		ComposeDuplicator,
		ComposeFileCipher,
		ComposeImageService,
		ComposeInspectionService,
		ComposePreparationProjector,
		ComposePreparationService,
		ComposePresenter,
		ComposeProjectStore,
		ComposeReleaseService,
		ComposeService,
		ComposeSourceEditor,
		ComposeSourceService,
	],
	exports: [
		ComposeFileCipher,
		ComposePresenter,
		ComposeService,
		ComposeSourceEditor,
	],
})
export class ComposeModule {}
