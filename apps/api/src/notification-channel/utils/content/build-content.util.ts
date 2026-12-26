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
import type {
	NotificationContent,
	NotificationField,
} from '../../types/notification-content.types';
import { formatDateTime } from './content-format.util';

const BUILD_TYPE = 'build';

type ServicePayload = NotificationPayloadOf<
	| typeof NotificationEvent.APP_DEPLOY
	| typeof NotificationEvent.APP_BUILD_ERROR
	| typeof NotificationEvent.SERVICE_CRASHED
	| typeof NotificationEvent.SERVICE_UNHEALTHY
	| typeof NotificationEvent.SCHEDULE_FAILED
	| typeof NotificationEvent.BACKUP_MISSING
>;

export function serviceFields(
	payload: ServicePayload,
	withEnvironment: boolean
): NotificationField[] {
	return [
		{
			name: NOTIFICATION_FIELD.PROJECT,
			value: payload.projectName,
			emoji: NOTIFICATION_EMOJI.PROJECT,
		},
		{
			name: NOTIFICATION_FIELD.APPLICATION,
			value: payload.applicationName,
			emoji: NOTIFICATION_EMOJI.APPLICATION,
		},
		...(withEnvironment
			? [
					{
						name: NOTIFICATION_FIELD.ENVIRONMENT,
						value: payload.environmentName,
						emoji: NOTIFICATION_EMOJI.ENVIRONMENT,
					},
				]
			: []),
		{
			name: NOTIFICATION_FIELD.TYPE,
			value: payload.applicationType,
			emoji: NOTIFICATION_EMOJI.TYPE,
		},
	];
}

function customSubject(payload: ServicePayload, occurredAt: Date) {
	return {
		projectName: payload.projectName,
		applicationName: payload.applicationName,
		applicationType: payload.applicationType,
		buildLink: payload.link,
		timestamp: occurredAt.toISOString(),
		date: formatDateTime(occurredAt),
	};
}

export function buildSuccessContent(
	payload: NotificationPayloadOf<typeof NotificationEvent.APP_DEPLOY>,
	occurredAt: Date
): NotificationContent {
	return {
		title: 'Build Success',
		emoji: NOTIFICATION_EMOJI.SUCCESS,
		tone: NotificationTone.SUCCESS,
		occurredAt,
		fields: serviceFields(payload, true),
		status: NOTIFICATION_STATUS.SUCCESSFUL,
		errorMessage: null,
		link: payload.link
			? { label: NOTIFICATION_LINK_LABEL.BUILD, url: payload.link }
			: null,
		footer: NOTIFICATION_FOOTER.BUILD,
		emailSubject: `Build success for ${payload.applicationName}`,
		summary: `Your build for ${payload.applicationName} was successful.`,
		ntfyTags: NTFY_TAG.SUCCESS,
		custom: {
			title: 'Build Success',
			message: 'Build completed successfully',
			...customSubject(payload, occurredAt),
			environmentName: payload.environmentName,
			status: 'success',
			type: BUILD_TYPE,
		},
		message: null,
	};
}

export function buildErrorContent(
	payload: NotificationPayloadOf<typeof NotificationEvent.APP_BUILD_ERROR>,
	occurredAt: Date
): NotificationContent {
	return {
		title: 'Build Failed',
		emoji: NOTIFICATION_EMOJI.WARNING,
		tone: NotificationTone.FAILURE,
		occurredAt,
		fields: serviceFields(payload, false),
		status: NOTIFICATION_STATUS.FAILED,
		errorMessage: payload.errorMessage,
		link: payload.link
			? { label: NOTIFICATION_LINK_LABEL.BUILD, url: payload.link }
			: null,
		footer: NOTIFICATION_FOOTER.BUILD,
		emailSubject: `Build failed for ${payload.applicationName}`,
		summary: `Your build for ${payload.applicationName} failed.`,
		ntfyTags: NTFY_TAG.WARNING,
		custom: {
			title: 'Build Error',
			message: 'Build failed with errors',
			...customSubject(payload, occurredAt),
			errorMessage: payload.errorMessage,
			status: 'error',
			type: BUILD_TYPE,
		},
		message: null,
	};
}
