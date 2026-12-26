/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { NotificationEvent } from '@snapflow/schemas/notification-channel/enums/notification-event.enum';
import type { NoticeAction } from '../../../notification/types/notice.types';
import {
	NOTIFICATION_EMOJI,
	NOTIFICATION_FIELD,
	NOTIFICATION_FOOTER,
	NOTIFICATION_TEST,
	NotificationTone,
	NTFY_TAG,
} from '../../constants/notification-copy.constants';
import type { NotificationPayloadOf } from '../../schemas/notification-payload.schema';
import type {
	NotificationContent,
	NotificationContext,
	NotificationLink,
} from '../../types/notification-content.types';
import { dashboardLink } from '../notification-link.util';
import { formatDateTime, formatPercent } from './content-format.util';

const ALERT_STATUS = 'alert';
const SERVER_THRESHOLD_ALERT_TYPE = 'machine-threshold';

type OrganizationNoticePayload = NotificationPayloadOf<
	| typeof NotificationEvent.BILLING_LOW_BALANCE
	| typeof NotificationEvent.MACHINE_OFFLINE
>;

const ORGANIZATION_NOTICE: Readonly<
	Record<
		OrganizationNoticePayload['event'],
		{ title: string; type: string; footer: string }
	>
> = {
	[NotificationEvent.BILLING_LOW_BALANCE]: {
		title: 'Billing Notice',
		type: 'billing-notice',
		footer: NOTIFICATION_FOOTER.BILLING,
	},
	[NotificationEvent.MACHINE_OFFLINE]: {
		title: 'Machine Alert',
		type: 'machine-offline',
		footer: NOTIFICATION_FOOTER.MACHINE,
	},
};

function noticeLink(
	action: NoticeAction,
	{ dashboardUrl, organizationId }: NotificationContext
): NotificationLink | null {
	const url = dashboardLink(dashboardUrl, organizationId, action);
	return url ? { label: action.label, url } : null;
}

export function serverThresholdContent(
	payload: NotificationPayloadOf<typeof NotificationEvent.SERVER_THRESHOLD>,
	occurredAt: Date,
	context: NotificationContext
): NotificationContent {
	const title = `Machine ${payload.type} Alert`;
	const link = noticeLink(payload.action, context);
	return {
		title,
		emoji: NOTIFICATION_EMOJI.WARNING,
		tone: NotificationTone.ALERT,
		occurredAt,
		fields: [
			{
				name: NOTIFICATION_FIELD.MACHINE_NAME,
				value: payload.machineName,
				emoji: NOTIFICATION_EMOJI.MACHINE,
			},
			{
				name: NOTIFICATION_FIELD.TYPE,
				value: payload.type,
				emoji: NOTIFICATION_EMOJI.TYPE,
			},
			{
				name: NOTIFICATION_FIELD.CURRENT_VALUE,
				value: formatPercent(payload.value),
				emoji: NOTIFICATION_EMOJI.SIZE,
			},
			{
				name: NOTIFICATION_FIELD.THRESHOLD,
				value: formatPercent(payload.threshold),
				emoji: NOTIFICATION_EMOJI.WARNING,
			},
			{
				name: NOTIFICATION_FIELD.MESSAGE,
				value: payload.message,
				emoji: NOTIFICATION_EMOJI.MESSAGE,
			},
		],
		status: null,
		errorMessage: null,
		link,
		footer: NOTIFICATION_FOOTER.MACHINE,
		emailSubject: `Machine ${payload.type} alert for ${payload.machineName}`,
		summary: payload.message,
		ntfyTags: NTFY_TAG.WARNING,
		custom: {
			title,
			message: payload.message,
			machineName: payload.machineName,
			type: payload.type,
			currentValue: payload.value,
			threshold: payload.threshold,
			link: link?.url ?? null,
			timestamp: occurredAt.toISOString(),
			date: formatDateTime(occurredAt),
			status: ALERT_STATUS,
			alertType: SERVER_THRESHOLD_ALERT_TYPE,
		},
		message: null,
	};
}

export function organizationNoticeContent(
	payload: OrganizationNoticePayload,
	occurredAt: Date,
	context: NotificationContext
): NotificationContent {
	const { title, type, footer } = ORGANIZATION_NOTICE[payload.event];
	const link = noticeLink(payload.action, context);
	const machineName =
		payload.event === NotificationEvent.MACHINE_OFFLINE
			? payload.machineName
			: null;
	return {
		title,
		emoji: NOTIFICATION_EMOJI.WARNING,
		tone: NotificationTone.ALERT,
		occurredAt,
		fields: [
			{
				name: NOTIFICATION_FIELD.ORGANIZATION,
				value: payload.organizationName,
				emoji: NOTIFICATION_EMOJI.ORGANIZATION,
			},
			...(machineName === null
				? []
				: [
						{
							name: NOTIFICATION_FIELD.MACHINE_NAME,
							value: machineName,
							emoji: NOTIFICATION_EMOJI.MACHINE,
						},
					]),
			{
				name: NOTIFICATION_FIELD.MESSAGE,
				value: payload.headline,
				emoji: NOTIFICATION_EMOJI.MESSAGE,
			},
			{
				name: NOTIFICATION_FIELD.DETAILS,
				value: payload.detail,
				emoji: NOTIFICATION_EMOJI.BALANCE,
			},
		],
		status: null,
		errorMessage: null,
		link,
		footer,
		emailSubject: payload.subject,
		summary: payload.detail,
		ntfyTags: NTFY_TAG.WARNING,
		custom: {
			title,
			message: payload.headline,
			organizationName: payload.organizationName,
			...(machineName === null ? {} : { machineName }),
			headline: payload.headline,
			detail: payload.detail,
			link: link?.url ?? null,
			timestamp: occurredAt.toISOString(),
			date: formatDateTime(occurredAt),
			status: ALERT_STATUS,
			type,
		},
		message: null,
	};
}

export function testContent(occurredAt: Date): NotificationContent {
	return {
		title: NOTIFICATION_TEST.TITLE,
		emoji: NOTIFICATION_EMOJI.TEST,
		tone: NotificationTone.SUCCESS,
		occurredAt,
		fields: [],
		status: null,
		errorMessage: null,
		link: null,
		footer: NOTIFICATION_FOOTER.TEST,
		emailSubject: NOTIFICATION_TEST.EMAIL_SUBJECT,
		summary: NOTIFICATION_TEST.MESSAGE,
		ntfyTags: NTFY_TAG.NONE,
		custom: {
			title: NOTIFICATION_TEST.TITLE,
			message: NOTIFICATION_TEST.MESSAGE,
		},
		message: NOTIFICATION_TEST.MESSAGE,
	};
}
