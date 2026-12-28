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
import { RealtimeOutboxDeduplication } from './entities/realtime-outbox-deduplication.entity';
import { RealtimeOutboxEvent } from './entities/realtime-outbox-event.entity';
import { DelayedNoticeListener } from './managers/delayed-notice.listener';
import { NoticeEmailSender } from './services/notice-email-sender.service';
import { NotificationService } from './services/notification.service';
import { RealtimeOutboxDispatcherService } from './services/realtime-outbox-dispatcher.service';
import { RealtimeOutboxSubscriber } from './subscribers/realtime-outbox.subscriber';

@Module({
	imports: [
		MikroOrmModule.forFeature([
			RealtimeOutboxDeduplication,
			RealtimeOutboxEvent,
		]),
	],
	providers: [
		RealtimeOutboxDispatcherService,
		NotificationService,
		DelayedNoticeListener,
		NoticeEmailSender,
		RealtimeOutboxSubscriber,
	],
	exports: [NoticeEmailSender, RealtimeOutboxDispatcherService],
})
export class NotificationModule {}
