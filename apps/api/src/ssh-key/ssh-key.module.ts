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
import { EncryptionModule } from '../infra/encryption/encryption.module';
import { OrganizationModule } from '../organization/organization.module';
import { SshKeyController } from './controllers/ssh-key.controller';
import { SshKnownHostController } from './controllers/ssh-known-host.controller';
import { SshKey } from './entities/ssh-key.entity';
import { SshKnownHost } from './entities/ssh-known-host.entity';
import { SshKeyService } from './services/ssh-key.service';
import { SshKeyCipher } from './services/ssh-key-cipher.service';
import { SshKnownHostService } from './services/ssh-known-host.service';

@Module({
	imports: [
		MikroOrmModule.forFeature([SshKey, SshKnownHost]),
		EncryptionModule,
		OrganizationModule,
	],
	controllers: [SshKeyController, SshKnownHostController],
	providers: [SshKeyCipher, SshKeyService, SshKnownHostService],
	exports: [SshKeyService, SshKnownHostService],
})
export class SshKeyModule {}
