/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { NotificationEvent } from '@snapflow/schemas/notification-channel/enums/notification-event.enum';
import type { NotificationPayload } from '../../schemas/notification-payload.schema';
import type {
	NotificationContent,
	NotificationContext,
} from '../../types/notification-content.types';
import {
	organizationNoticeContent,
	serverThresholdContent,
} from './alert-content.util';
import {
	databaseBackupContent,
	volumeBackupContent,
} from './backup-content.util';
import { backupMissingContent } from './backup-missing-content.util';
import { buildErrorContent, buildSuccessContent } from './build-content.util';
import { scheduleContent } from './schedule-content.util';
import { serviceStateContent } from './service-content.util';

export function notificationContent(
	payload: NotificationPayload,
	occurredAt: Date,
	context: NotificationContext
): NotificationContent {
	switch (payload.event) {
		case NotificationEvent.APP_DEPLOY:
			return buildSuccessContent(payload, occurredAt);
		case NotificationEvent.APP_BUILD_ERROR:
			return buildErrorContent(payload, occurredAt);
		case NotificationEvent.DATABASE_BACKUP:
			return databaseBackupContent(payload, occurredAt);
		case NotificationEvent.VOLUME_BACKUP:
			return volumeBackupContent(payload, occurredAt);
		case NotificationEvent.SERVER_THRESHOLD:
			return serverThresholdContent(payload, occurredAt, context);
		case NotificationEvent.SERVICE_CRASHED:
		case NotificationEvent.SERVICE_UNHEALTHY:
			return serviceStateContent(payload, occurredAt);
		case NotificationEvent.SCHEDULE_FAILED:
			return scheduleContent(payload, occurredAt);
		case NotificationEvent.BACKUP_MISSING:
			return backupMissingContent(payload, occurredAt);
		case NotificationEvent.BILLING_LOW_BALANCE:
		case NotificationEvent.MACHINE_OFFLINE:
			return organizationNoticeContent(payload, occurredAt, context);
	}
}
