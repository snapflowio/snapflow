/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { NotificationEvent } from '@snapflow/schemas/notification-channel/enums/notification-event.enum';
import {
	NOTIFICATION_EMOJI,
	NOTIFICATION_FIELD,
	NOTIFICATION_FOOTER,
	NOTIFICATION_LINK_LABEL,
	NOTIFICATION_STATUS,
	NotificationTone,
	NTFY_TAG,
} from '../../constants/notification-copy.constants';
import type { NotificationPayloadOf } from '../../schemas/notification-payload.schema';
import type { NotificationContent } from '../../types/notification-content.types';
import { serviceFields } from './build-content.util';
import { formatDateTime } from './content-format.util';

const BACKUP_MISSING_TYPE = 'backup-missing';
const TITLE = 'Backup Missing';

export function backupMissingContent(
	payload: NotificationPayloadOf<typeof NotificationEvent.BACKUP_MISSING>,
	occurredAt: Date
): NotificationContent {
	const { applicationName, backupName, days, lastSucceededAt } = payload;
	const summary = `The backup ${backupName} of ${applicationName} has not succeeded for ${days} ${days === 1 ? 'day' : 'days'}.`;
	return {
		title: TITLE,
		emoji: NOTIFICATION_EMOJI.WARNING,
		tone: NotificationTone.FAILURE,
		occurredAt,
		fields: [
			...serviceFields(payload, true),
			{
				name: NOTIFICATION_FIELD.BACKUP,
				value: backupName,
				emoji: NOTIFICATION_EMOJI.VOLUME,
			},
			{
				name: NOTIFICATION_FIELD.LAST_BACKUP,
				value: lastSucceededAt
					? formatDateTime(new Date(lastSucceededAt))
					: 'Never',
				emoji: NOTIFICATION_EMOJI.CLOCK,
			},
		],
		status: NOTIFICATION_STATUS.FAILED,
		errorMessage: null,
		link: payload.link
			? { label: NOTIFICATION_LINK_LABEL.BACKUP, url: payload.link }
			: null,
		footer: NOTIFICATION_FOOTER.BACKUP,
		emailSubject: `No recent backup of ${applicationName}`,
		summary,
		ntfyTags: NTFY_TAG.WARNING,
		custom: {
			title: TITLE,
			message: summary,
			projectName: payload.projectName,
			applicationName,
			applicationType: payload.applicationType,
			environmentName: payload.environmentName,
			backupName,
			days,
			lastSucceededAt,
			link: payload.link,
			timestamp: occurredAt.toISOString(),
			date: formatDateTime(occurredAt),
			status: 'error',
			type: BACKUP_MISSING_TYPE,
		},
		message: null,
	};
}
