/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Global, Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AdminOnlineUserController } from './controllers/admin-online-user.controller';
import { NotificationGateway } from './gateways/notification.gateway';
import { NotificationEmitter } from './gateways/notification-emitter.abstract';
import { NotificationTransportModule } from './notification-transport.module';

@Global()
@Module({
	imports: [NotificationTransportModule, AuthModule],
	controllers: [AdminOnlineUserController],
	providers: [
		NotificationGateway,
		{ provide: NotificationEmitter, useExisting: NotificationGateway },
	],
	exports: [NotificationEmitter],
})
export class NotificationGatewayModule {}
