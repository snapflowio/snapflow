/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */
import { NotificationChannel } from '../../notification-channel/entities/notification-channel.entity';
import type { WebhookEndpoint } from '../../webhook/entities/webhook-endpoint.entity';
import { DASHBOARD_NOTICE_PATH } from '../constants/notice.constants';
import type { NoticeCopy } from '../types/notice.types';

export function deliveryTargetDisabledNoticeCopy(
	organizationName: string,
	target: WebhookEndpoint | NotificationChannel,
	disableAfterDays: number
): NoticeCopy {
	const note = `You received this because you own or administer ${organizationName}.`;
	if (target instanceof NotificationChannel) {
		return {
			subject: `The notification channel ${target.name} of ${organizationName} was disabled`,
			heading: 'Notification channel disabled',
			paragraphs: [
				`Every notification to ${target.name} failed for ${disableAfterDays} days, so Snapflow stopped sending notifications to it.`,
				'Fix the channel settings, then enable it again and resend the notifications you need from its delivery log.',
			],
			note,
			action: {
				label: 'Review notification channels',
				path: DASHBOARD_NOTICE_PATH.NOTIFICATIONS,
			},
		};
	}
	return {
		subject: `A webhook endpoint of ${organizationName} was disabled`,
		heading: 'Webhook endpoint disabled',
		paragraphs: [
			`Every delivery to ${target.url} failed for ${disableAfterDays} days, so Snapflow stopped sending events to it.`,
			'Fix the endpoint, then enable it again and resend the deliveries you need from the delivery log.',
		],
		note,
		action: { label: 'Review webhooks', path: DASHBOARD_NOTICE_PATH.WEBHOOKS },
	};
}
