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
	MATTERMOST_CHANNEL_PREFIX,
	MATTERMOST_DEFAULT_USERNAME,
	NOTIFICATION_FIELD,
} from '../../constants/notification-copy.constants';
import type {
	ChannelRequest,
	NotificationContent,
} from '../../types/notification-content.types';
import { truncate } from '../content/content-format.util';
import { dateFields, heading, jsonRequest } from './render-request.util';

function mattermostText(content: NotificationContent): string {
	if (content.message) return content.message;
	const lines = [...content.fields, ...dateFields(content)].map(
		(field) => `**${field.name}:** ${field.value}`
	);
	const error = content.errorMessage
		? `\n\n**${NOTIFICATION_FIELD.ERROR_SHORT}:**\n\`\`\`\n${truncate(content.errorMessage, ERROR_TRUNCATION.MATTERMOST, ERROR_TRUNCATION.ELLIPSIS)}\n\`\`\``
		: '';
	const link = content.link
		? `\n\n[${content.link.label}](${content.link.url})`
		: '';
	return `**${heading(content)}**\n\n${lines.join('\n')}${error}${link}`;
}

export function mattermostRequest(
	config: NotificationChannelConfigOf<NotificationChannelType.MATTERMOST>,
	content: NotificationContent
): ChannelRequest {
	const channel = config.channel?.replace(MATTERMOST_CHANNEL_PREFIX, '');
	return jsonRequest(config.webhookUrl, {
		text: mattermostText(content),
		username: config.username || MATTERMOST_DEFAULT_USERNAME,
		...(channel ? { channel: `${MATTERMOST_CHANNEL_PREFIX}${channel}` } : {}),
	});
}
