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
import { Delivery } from './entities/delivery.entity';
import { DeliveryAttempt } from './entities/delivery-attempt.entity';
import { DeliveryMessage } from './entities/delivery-message.entity';
import { DeliveryLogService } from './services/delivery-log.service';

@Module({
	imports: [
		MikroOrmModule.forFeature([DeliveryMessage, Delivery, DeliveryAttempt]),
	],
	providers: [DeliveryLogService],
	exports: [DeliveryLogService],
})
export class DeliveryModule {}
