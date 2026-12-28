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
import { DeploymentModule } from '../deployment/deployment.module';
import { EnvironmentModule } from '../environment/environment.module';
import { EncryptionModule } from '../infra/encryption/encryption.module';
import { LocationModule } from '../location/location.module';
import { MachineJobModule } from '../machine-job/machine-job.module';
import { OrganizationModule } from '../organization/organization.module';
import { RegistryModule } from '../registry/registry.module';
import { ServiceModule } from '../service/service.module';
import { VolumeModule } from '../volume/volume.module';
import { WorkloadModule } from '../workload/workload.module';
import { DatabaseController } from './controllers/database.controller';
import { Database } from './entities/database.entity';
import { DatabaseCertificateAuthority } from './entities/database-certificate-authority.entity';
import { DatabaseService } from './services/database.service';
import { DatabaseCredentialService } from './services/database-credential.service';
import { DatabaseDataService } from './services/database-data.service';
import { DatabaseDeploymentHandler } from './services/database-deployment.handler';
import { DatabaseDuplicator } from './services/database-duplicator.service';
import { DatabaseExternalPortService } from './services/database-external-port.service';
import { DatabasePasswordService } from './services/database-password.service';
import { DatabaseRuntimeService } from './services/database-runtime.service';
import { DatabaseTlsService } from './services/database-tls.service';
import { DatabaseVersionService } from './services/database-version.service';

@Module({
	imports: [
		MikroOrmModule.forFeature([Database, DatabaseCertificateAuthority]),
		AuthModule,
		DeploymentModule,
		EncryptionModule,
		EnvironmentModule,
		MachineJobModule,
		OrganizationModule,
		RegistryModule,
		ServiceModule,
		VolumeModule,
		WorkloadModule,
		LocationModule,
	],
	controllers: [DatabaseController],
	providers: [
		DatabaseCredentialService,
		DatabaseDataService,
		DatabaseDeploymentHandler,
		DatabaseDuplicator,
		DatabaseExternalPortService,
		DatabasePasswordService,
		DatabaseRuntimeService,
		DatabaseService,
		DatabaseTlsService,
		DatabaseVersionService,
	],
	exports: [
		DatabaseCredentialService,
		DatabaseExternalPortService,
		DatabasePasswordService,
		DatabaseService,
	],
})
export class DatabaseModule {}
