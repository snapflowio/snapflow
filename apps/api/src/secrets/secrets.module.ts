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
import { EnvironmentEnvCipher } from '../environment/services/environment-env-cipher.service';
import { IdempotencyModule } from '../idempotency/idempotency.module';
import { EncryptionModule } from '../infra/encryption/encryption.module';
import { OrganizationModule } from '../organization/organization.module';
import { ProjectEnvCipher } from '../project/services/project-env-cipher.service';
import { ServiceSecretCipher } from '../service/services/configuration/service-secret-cipher.service';
import { WorkloadSecretBinding } from '../workload/entities/workload-secret-binding.entity';
import { WorkloadSecretBindingSet } from '../workload/entities/workload-secret-binding-set.entity';
import { SecretController } from './controllers/secret.controller';
import { SecretBindingController } from './controllers/secret-binding.controller';
import { SecretVersionController } from './controllers/secret-version.controller';
import { Secret } from './entities/secret.entity';
import { SecretDeliveryEvent } from './entities/secret-delivery-event.entity';
import { SecretVersion } from './entities/secret-version.entity';
import { MachineWorkloadSecretDeliveryService } from './services/machine-workload-secret-delivery.service';
import { SecretService } from './services/secret.service';
import { SecretResourceService } from './services/secret-resource.service';
import { SecretValueService } from './services/secret-value.service';
import { SecretVersionCipherService } from './services/secret-version-cipher.service';
import { ServiceSecretReferenceService } from './services/service-secret-reference.service';
import { WorkloadSecretEnvCipher } from './services/workload-secret-env-cipher.service';

@Module({
	imports: [
		MikroOrmModule.forFeature([
			Secret,
			SecretVersion,
			WorkloadSecretBinding,
			WorkloadSecretBindingSet,
			SecretDeliveryEvent,
		]),
		EncryptionModule,
		IdempotencyModule,
		OrganizationModule,
	],
	controllers: [
		SecretController,
		SecretVersionController,
		SecretBindingController,
	],
	providers: [
		EnvironmentEnvCipher,
		ProjectEnvCipher,
		ServiceSecretCipher,
		ServiceSecretReferenceService,
		SecretService,
		SecretResourceService,
		SecretVersionCipherService,
		MachineWorkloadSecretDeliveryService,
		SecretValueService,
		WorkloadSecretEnvCipher,
	],
	exports: [
		SecretService,
		SecretResourceService,
		MachineWorkloadSecretDeliveryService,
		SecretValueService,
		WorkloadSecretEnvCipher,
	],
})
export class SecretsModule {}
