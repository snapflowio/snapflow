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
import { DeliveryModule } from '../delivery/delivery.module';
import { EncryptionModule } from '../infra/encryption/encryption.module';
import { OutboxModule } from '../infra/outbox/outbox.module';
import { MachineModule } from '../machine/machine.module';
import { OrganizationModule } from '../organization/organization.module';
import { MachineThresholdController } from './controllers/machine-threshold.controller';
import { NotificationChannelController } from './controllers/notification-channel.controller';
import { NotificationDeliveryController } from './controllers/notification-delivery.controller';
import { MachineThreshold } from './entities/machine-threshold.entity';
import { NotificationChannel } from './entities/notification-channel.entity';
import { NotificationTriggerListener } from './managers/notification-trigger.listener';
import { MachineThresholdService } from './services/machine-threshold.service';
import { NotificationChannelService } from './services/notification-channel.service';
import { NotificationChannelCipher } from './services/notification-channel-cipher.service';
import { NotificationDeliveryService } from './services/notification-delivery.service';
import { NotificationSenderService } from './services/notification-sender.service';

@Module({
	imports: [
		MikroOrmModule.forFeature([MachineThreshold, NotificationChannel]),
		AuthModule,
		DeliveryModule,
		EncryptionModule,
		MachineModule,
		OrganizationModule,
		OutboxModule,
	],
	controllers: [
		MachineThresholdController,
		NotificationChannelController,
		NotificationDeliveryController,
	],
	providers: [
		MachineThresholdService,
		NotificationChannelCipher,
		NotificationSenderService,
		NotificationChannelService,
		NotificationDeliveryService,
		NotificationTriggerListener,
	],
	exports: [NotificationSenderService],
})
export class NotificationChannelModule {}
