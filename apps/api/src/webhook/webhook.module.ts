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
import { DeliveryModule } from '../delivery/delivery.module';
import { EncryptionModule } from '../infra/encryption/encryption.module';
import { OutboxModule } from '../infra/outbox/outbox.module';
import { OrganizationModule } from '../organization/organization.module';
import { WebhookDeliveryController } from './controllers/webhook-delivery.controller';
import { WebhookEndpointController } from './controllers/webhook-endpoint.controller';
import { WebhookEndpoint } from './entities/webhook-endpoint.entity';
import { DeploymentWebhookListener } from './managers/deployment-webhook.listener';
import { VolumeWebhookListener } from './managers/volume-webhook.listener';
import { WebhookDeliveryService } from './services/webhook-delivery.service';
import { WebhookEndpointService } from './services/webhook-endpoint.service';
import { WebhookSecretService } from './services/webhook-secret.service';
import { WebhookSenderService } from './services/webhook-sender.service';

@Module({
	imports: [
		MikroOrmModule.forFeature([WebhookEndpoint]),
		DeliveryModule,
		EncryptionModule,
		OrganizationModule,
		OutboxModule,
	],
	controllers: [WebhookEndpointController, WebhookDeliveryController],
	providers: [
		WebhookSecretService,
		WebhookSenderService,
		WebhookEndpointService,
		WebhookDeliveryService,
		DeploymentWebhookListener,
		VolumeWebhookListener,
	],
	exports: [WebhookSenderService],
})
export class WebhookModule {}
