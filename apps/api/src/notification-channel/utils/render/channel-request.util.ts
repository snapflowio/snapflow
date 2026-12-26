/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { NotificationChannelType } from '@snapflow/schemas/notification-channel/enums/notification-channel-type.enum';
import type { NotificationChannelConfig } from '@snapflow/schemas/notification-channel/schemas/notification-channel-config.schema';
import type {
	ChannelRequest,
	NotificationContent,
} from '../../types/notification-content.types';
import { customRequest, larkRequest, teamsRequest } from './card-request.util';
import { discordRequest } from './discord-request.util';
import { mattermostRequest } from './mattermost-request.util';
import {
	gotifyRequest,
	ntfyRequest,
	pushoverRequest,
} from './push-request.util';
import { slackRequest } from './slack-request.util';
import { telegramRequest } from './telegram-request.util';

export type HttpChannelConfig = Exclude<
	NotificationChannelConfig,
	{ type: NotificationChannelType.EMAIL }
>;

export function channelRequest(
	config: HttpChannelConfig,
	content: NotificationContent
): ChannelRequest {
	switch (config.type) {
		case NotificationChannelType.SLACK:
			return slackRequest(config, content);
		case NotificationChannelType.TELEGRAM:
			return telegramRequest(config, content);
		case NotificationChannelType.DISCORD:
			return discordRequest(config, content);
		case NotificationChannelType.GOTIFY:
			return gotifyRequest(config, content);
		case NotificationChannelType.NTFY:
			return ntfyRequest(config, content);
		case NotificationChannelType.MATTERMOST:
			return mattermostRequest(config, content);
		case NotificationChannelType.PUSHOVER:
			return pushoverRequest(config, content);
		case NotificationChannelType.CUSTOM:
			return customRequest(config, content);
		case NotificationChannelType.LARK:
			return larkRequest(config, content);
		case NotificationChannelType.TEAMS:
			return teamsRequest(config, content);
	}
}

export function channelDestinations(config: HttpChannelConfig): string[] {
	switch (config.type) {
		case NotificationChannelType.GOTIFY:
		case NotificationChannelType.NTFY:
			return [config.serverUrl];
		case NotificationChannelType.CUSTOM:
			return [config.endpoint];
		case NotificationChannelType.TELEGRAM:
		case NotificationChannelType.PUSHOVER:
			return [];
		default:
			return [config.webhookUrl];
	}
}
