/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { NotificationEvent } from '@snapflow/schemas/notification-channel/enums/notification-event.enum';
import { ServiceRuntimeState } from '@snapflow/schemas/service/enums/service-runtime-state.enum';
import {
	NOTIFICATION_EMOJI,
	NOTIFICATION_FOOTER,
	NOTIFICATION_LINK_LABEL,
	NOTIFICATION_STATUS,
	NotificationTone,
	NTFY_TAG,
} from '../../constants/notification-copy.constants';
import type {
	NotificationPayloadOf,
	ServiceUnhealthyCause,
} from '../../schemas/notification-payload.schema';
import type { NotificationContent } from '../../types/notification-content.types';
import { serviceFields } from './build-content.util';
import { formatDateTime } from './content-format.util';

const UNHEALTHY_SUMMARY: Readonly<Record<ServiceUnhealthyCause, string>> = {
	[ServiceRuntimeState.DEGRADED]:
		'runs only partly: some of its replicas or containers fail or are unhealthy.',
	[ServiceRuntimeState.UNHEALTHY]: 'runs, but its health check fails.',
	[ServiceRuntimeState.UNREACHABLE]:
		'runs, but its public link does not answer.',
	[ServiceRuntimeState.MACHINE_UNAVAILABLE]:
		'is down because the machine it runs on is unavailable.',
};

const CRASHED = {
	title: 'Service Crashed',
	verb: 'crashed',
	summary: 'keeps crashing or stopped unexpectedly.',
	message: 'Service keeps crashing or stopped unexpectedly',
	type: 'service-crashed',
} as const;

const UNHEALTHY = {
	title: 'Service Unhealthy',
	verb: 'is unhealthy',
	message: 'Service is not running as it should',
	type: 'service-unhealthy',
} as const;

export function serviceStateContent(
	payload: NotificationPayloadOf<
		| typeof NotificationEvent.SERVICE_CRASHED
		| typeof NotificationEvent.SERVICE_UNHEALTHY
	>,
	occurredAt: Date
): NotificationContent {
	const { applicationName, link } = payload;
	const outcome =
		payload.event === NotificationEvent.SERVICE_CRASHED
			? CRASHED
			: { ...UNHEALTHY, summary: UNHEALTHY_SUMMARY[payload.cause] };
	return {
		title: outcome.title,
		emoji: NOTIFICATION_EMOJI.FAILED,
		tone: NotificationTone.FAILURE,
		occurredAt,
		fields: serviceFields(payload, true),
		status: NOTIFICATION_STATUS.FAILED,
		errorMessage:
			payload.event === NotificationEvent.SERVICE_CRASHED
				? payload.crashReason
				: null,
		link: link ? { label: NOTIFICATION_LINK_LABEL.LOGS, url: link } : null,
		footer: NOTIFICATION_FOOTER.SERVICE,
		emailSubject: `${applicationName} ${outcome.verb}`,
		summary: `${applicationName} ${outcome.summary}`,
		ntfyTags: NTFY_TAG.FAILED,
		custom: {
			title: outcome.title,
			message: outcome.message,
			projectName: payload.projectName,
			applicationName,
			applicationType: payload.applicationType,
			environmentName: payload.environmentName,
			...('cause' in payload ? { cause: payload.cause } : {}),
			link,
			timestamp: occurredAt.toISOString(),
			date: formatDateTime(occurredAt),
			status: 'error',
			type: outcome.type,
		},
		message: null,
	};
}
