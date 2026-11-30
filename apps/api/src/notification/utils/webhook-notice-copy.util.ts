/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { DASHBOARD_NOTICE_PATH } from '../constants/notice.constants';
import type { WebhookEndpointDisabledNoticeEvent } from '../events/webhook-endpoint-disabled-notice.event';
import type { NoticeCopy } from '../types/notice.types';

export function webhookEndpointDisabledNoticeCopy(
	organizationName: string,
	event: Pick<WebhookEndpointDisabledNoticeEvent, 'url'>,
	disableAfterDays: number
): NoticeCopy {
	return {
		subject: `A webhook endpoint of ${organizationName} was disabled`,
		heading: 'Webhook endpoint disabled',
		paragraphs: [
			`Every delivery to ${event.url} failed for ${disableAfterDays} days, so Snapflow stopped sending events to it.`,
			'Fix the endpoint, then enable it again and resend the deliveries you need from the delivery log.',
		],
		note: `You received this because you own or administer ${organizationName}.`,
		action: { label: 'Review webhooks', path: DASHBOARD_NOTICE_PATH.WEBHOOKS },
	};
}
