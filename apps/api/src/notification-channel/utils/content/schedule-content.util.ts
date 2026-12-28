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

const RECOVERED = {
	title: 'Schedule Recovered',
	verb: 'works again',
	message: 'A scheduled command works again',
	emoji: NOTIFICATION_EMOJI.SUCCESS,
	tone: NotificationTone.SUCCESS,
	status: NOTIFICATION_STATUS.SUCCESSFUL,
	ntfyTags: NTFY_TAG.SUCCESS,
	customStatus: 'success',
	type: 'schedule-recovered',
} as const;

const FAILED = {
	title: 'Schedule Failed',
	verb: 'failed',
	message: 'A scheduled command failed',
	emoji: NOTIFICATION_EMOJI.FAILED,
	tone: NotificationTone.FAILURE,
	status: NOTIFICATION_STATUS.FAILED,
	ntfyTags: NTFY_TAG.FAILED,
	customStatus: 'error',
	type: 'schedule-failed',
} as const;

export function scheduleContent(
	payload: NotificationPayloadOf<typeof NotificationEvent.SCHEDULE_FAILED>,
	occurredAt: Date
): NotificationContent {
	const { scheduleName, applicationName, disabledReason, errorMessage } =
		payload;
	const outcome = payload.succeeded ? RECOVERED : FAILED;
	const summary = `The schedule ${scheduleName} of ${applicationName} ${outcome.verb}.`;
	return {
		title: outcome.title,
		emoji: outcome.emoji,
		tone: outcome.tone,
		occurredAt,
		fields: [
			...serviceFields(payload, true),
			{
				name: NOTIFICATION_FIELD.SCHEDULE,
				value: scheduleName,
				emoji: NOTIFICATION_EMOJI.CLOCK,
			},
		],
		status: outcome.status,
		errorMessage: disabledReason
			? `${disabledReason}\n${errorMessage}`
			: errorMessage,
		link: payload.link
			? { label: NOTIFICATION_LINK_LABEL.SCHEDULE, url: payload.link }
			: null,
		footer: NOTIFICATION_FOOTER.SCHEDULE,
		emailSubject: `Schedule ${scheduleName} ${outcome.verb}`,
		summary: disabledReason ? `${summary} ${disabledReason}` : summary,
		ntfyTags: outcome.ntfyTags,
		custom: {
			title: outcome.title,
			message: outcome.message,
			projectName: payload.projectName,
			applicationName,
			applicationType: payload.applicationType,
			environmentName: payload.environmentName,
			scheduleName,
			errorMessage,
			disabledReason,
			link: payload.link,
			timestamp: occurredAt.toISOString(),
			date: formatDateTime(occurredAt),
			status: outcome.customStatus,
			type: outcome.type,
		},
		message: null,
	};
}
