/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { NotificationChannelType } from '@snapflow/schemas/notification-channel/enums/notification-channel-type.enum';
import type { NotificationChannelConfigOf } from '@snapflow/schemas/notification-channel/schemas/notification-channel-config.schema';
import {
	ERROR_TRUNCATION,
	NOTIFICATION_FIELD,
	TONE_STYLE,
} from '../../constants/notification-copy.constants';
import type {
	ChannelRequest,
	NotificationContent,
} from '../../types/notification-content.types';
import { formatDateTime, truncate } from '../content/content-format.util';
import { escapeMarkup, jsonRequest } from './render-request.util';

const SLACK_MARKDOWN_IN = ['fields'];

function slackFields(content: NotificationContent) {
	return [
		...content.fields.map((field) => ({
			title: field.name,
			value: escapeMarkup(field.value),
			short: true,
		})),
		{
			title: NOTIFICATION_FIELD.TIME,
			value: formatDateTime(content.occurredAt),
			short: true,
		},
		...(content.errorMessage
			? [
					{
						title: NOTIFICATION_FIELD.ERROR_SHORT,
						value: `\`\`\`${escapeMarkup(truncate(content.errorMessage, ERROR_TRUNCATION.SLACK, ERROR_TRUNCATION.ELLIPSIS))}\`\`\``,
						short: false,
					},
				]
			: []),
		...(content.link
			? [
					{
						title: NOTIFICATION_FIELD.DETAILS,
						value: `<${escapeMarkup(content.link.url)}|${escapeMarkup(content.link.label)}>`,
						short: false,
					},
				]
			: []),
	];
}

export function slackRequest(
	config: NotificationChannelConfigOf<NotificationChannelType.SLACK>,
	content: NotificationContent
): ChannelRequest {
	if (content.message) {
		return jsonRequest(config.webhookUrl, {
			channel: config.channel,
			text: escapeMarkup(content.message),
		});
	}
	const style = TONE_STYLE[content.tone];
	return jsonRequest(config.webhookUrl, {
		channel: config.channel,
		attachments: [
			{
				color: style.slack,
				pretext: `${style.slackIcon} *${escapeMarkup(content.title)}*`,
				fields: slackFields(content),
				mrkdwn_in: SLACK_MARKDOWN_IN,
			},
		],
	});
}
