/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Module } from '@nestjs/common';
import { NotificationModule } from '../../notification/notification.module';
import { NotificationChannelModule } from '../../notification-channel/notification-channel.module';
import { WebhookModule } from '../../webhook/webhook.module';
import { DeliveryDispatcherService } from '../services/delivery-dispatcher.service';
import { DeliveryDispatchJob } from './jobs/delivery-dispatch.job';

@Module({
	imports: [NotificationChannelModule, NotificationModule, WebhookModule],
	providers: [DeliveryDispatcherService, DeliveryDispatchJob],
})
export class DeliverySchedulerModule {}
