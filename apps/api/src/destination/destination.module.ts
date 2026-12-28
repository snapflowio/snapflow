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
import { ObjectStorageModule } from '../object-storage/object-storage.module';
import { OrganizationModule } from '../organization/organization.module';
import { DestinationController } from './controllers/destination.controller';
import { Destination } from './entities/destination.entity';
import { DestinationService } from './services/destination.service';
import { DestinationCipher } from './services/destination-cipher.service';
import { DestinationConnectionService } from './services/destination-connection.service';
import { DestinationObjectService } from './services/destination-object.service';
import { DestinationStoreService } from './services/destination-store.service';

@Module({
	imports: [
		MikroOrmModule.forFeature([Destination]),
		EncryptionModule,
		ObjectStorageModule,
		OrganizationModule,
	],
	controllers: [DestinationController],
	providers: [
		DestinationCipher,
		DestinationConnectionService,
		DestinationObjectService,
		DestinationService,
		DestinationStoreService,
	],
	exports: [
		DestinationObjectService,
		DestinationService,
		DestinationStoreService,
	],
})
export class DestinationModule {}
