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
import { EncryptionModule } from '../infra/encryption/encryption.module';
import { OrganizationModule } from '../organization/organization.module';
import { ProjectEnvCipher } from '../project/services/project-env-cipher.service';
import { SecretsModule } from '../secrets/secrets.module';
import { EnvironmentController } from './controllers/environment.controller';
import { Environment } from './entities/environment.entity';
import { EnvironmentService } from './services/environment.service';
import { EnvironmentEnvCipher } from './services/environment-env-cipher.service';
import { EnvironmentVariableService } from './services/environment-variable.service';

@Module({
	imports: [
		MikroOrmModule.forFeature([Environment]),
		AuthModule,
		EncryptionModule,
		OrganizationModule,
		SecretsModule,
	],
	controllers: [EnvironmentController],
	providers: [
		EnvironmentEnvCipher,
		EnvironmentService,
		EnvironmentVariableService,
		ProjectEnvCipher,
	],
	exports: [EnvironmentService, EnvironmentVariableService, ProjectEnvCipher],
})
export class EnvironmentModule {}
