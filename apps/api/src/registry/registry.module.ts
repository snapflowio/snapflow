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
import { IdempotencyModule } from '../idempotency/idempotency.module';
import { EncryptionModule } from '../infra/encryption/encryption.module';
import { RedisConnectionModule } from '../infra/redis/redis.module';
import { OrganizationModule } from '../organization/organization.module';
import { AdminRegistryController } from './controllers/admin-registry.controller';
import { RegistryController } from './controllers/registry.controller';
import { RegistryTokenKeysController } from './controllers/registry-token-keys.controller';
import { Registry } from './entities/registry.entity';
import { EcrCredentialsService } from './services/access/ecr-credentials.service';
import { MachineRegistryCredentialService } from './services/access/machine-registry-credential.service';
import { RegistryApiClient } from './services/access/registry-api-client.service';
import { RegistryLoginService } from './services/access/registry-login.service';
import { RegistryPasswordCipher } from './services/access/registry-password-cipher.service';
import { RegistryTokenService } from './services/access/registry-token.service';
import { RegistryTokenSigner } from './services/access/registry-token-signer.service';
import { RegistryService } from './services/registry.service';
import { RegistryImageService } from './services/registry-image.service';
import { RegistryImageCleanupService } from './services/registry-image-cleanup.service';
import { RegistryLookupService } from './services/registry-lookup.service';
import { RegistrySourceService } from './services/registry-source.service';
import { SnapshotManagerRegistryService } from './services/snapshot-manager-registry.service';

@Module({
	imports: [
		MikroOrmModule.forFeature([Registry]),
		EncryptionModule,
		IdempotencyModule,
		OrganizationModule,
		RedisConnectionModule,
	],
	controllers: [
		RegistryController,
		AdminRegistryController,
		RegistryTokenKeysController,
	],
	providers: [
		RegistryService,
		RegistryImageService,
		RegistryImageCleanupService,
		RegistryLookupService,
		RegistrySourceService,
		EcrCredentialsService,
		MachineRegistryCredentialService,
		RegistryApiClient,
		RegistryLoginService,
		RegistryPasswordCipher,
		RegistryTokenService,
		RegistryTokenSigner,
		SnapshotManagerRegistryService,
	],
	exports: [
		EcrCredentialsService,
		RegistryApiClient,
		RegistryService,
		RegistryImageService,
		RegistryImageCleanupService,
		RegistryLookupService,
		RegistrySourceService,
		MachineRegistryCredentialService,
		RegistryTokenService,
		SnapshotManagerRegistryService,
	],
})
export class RegistryModule {}
