/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import * as z from 'zod';
import { httpProtocolUrl } from '../../common/fields/string.field';
import { uniqueItems } from '../../common/refinements/unique-items.refinement';
import {
	contract,
	discriminatedContract,
} from '../../common/utils/contract.util';
import {
	DECORATION_DEFAULT,
	GOTIFY_PRIORITY,
	NOTIFICATION_CHANNEL_LIMITS,
	NTFY_PRIORITY,
	PUSHOVER_EMERGENCY_MESSAGE,
	PUSHOVER_EXPIRE_SECONDS,
	PUSHOVER_PRIORITY,
	PUSHOVER_RETRY_MINIMUM_SECONDS,
} from '../constants/notification-channel.constants';
import { NotificationChannelType } from '../enums/notification-channel-type.enum';

const requiredText = z
	.string()
	.trim()
	.nonempty()
	.max(NOTIFICATION_CHANNEL_LIMITS.FIELD_MAX_LENGTH);

const optionalText = z
	.string()
	.trim()
	.max(NOTIFICATION_CHANNEL_LIMITS.FIELD_MAX_LENGTH)
	.optional();

const channelUrl = httpProtocolUrl.max(
	NOTIFICATION_CHANNEL_LIMITS.FIELD_MAX_LENGTH
);

const webhookUrl = channelUrl.meta({
	description: 'Incoming webhook URL of the channel',
});

const decoration = z
	.boolean()
	.optional()
	.meta({
		description: `Prefix titles and fields with emoji, default ${DECORATION_DEFAULT}`,
	});

export const slackChannelSchema = contract(
	'SlackNotificationChannel',
	z.strictObject({
		type: z.literal(NotificationChannelType.SLACK),
		webhookUrl,
		channel: optionalText.meta({ description: 'Channel to post to' }),
	})
);

export const telegramChannelSchema = contract(
	'TelegramNotificationChannel',
	z.strictObject({
		type: z.literal(NotificationChannelType.TELEGRAM),
		botToken: requiredText.meta({ description: 'Bot API token' }),
		chatId: requiredText.meta({ description: 'Chat to post to' }),
		messageThreadId: optionalText.meta({
			description: 'Topic of a forum chat to post to',
		}),
	})
);

export const discordChannelSchema = contract(
	'DiscordNotificationChannel',
	z.strictObject({
		type: z.literal(NotificationChannelType.DISCORD),
		webhookUrl,
		decoration,
	})
);

export const emailChannelSchema = contract(
	'EmailNotificationChannel',
	z.strictObject({
		type: z.literal(NotificationChannelType.EMAIL),
		toAddresses: z
			.array(z.email({ error: 'Email is invalid' }).trim().toLowerCase())
			.min(1, { error: 'At least one email is required' })
			.max(NOTIFICATION_CHANNEL_LIMITS.EMAIL_RECIPIENTS_MAX)
			.check(uniqueItems)
			.meta({
				description:
					'Recipients; each must be a verified email of a member of the organization',
			}),
	})
);

export const gotifyChannelSchema = contract(
	'GotifyNotificationChannel',
	z.strictObject({
		type: z.literal(NotificationChannelType.GOTIFY),
		serverUrl: channelUrl.meta({ description: 'Gotify server URL' }),
		appToken: requiredText.meta({ description: 'Application token' }),
		priority: z
			.int()
			.min(GOTIFY_PRIORITY.MINIMUM)
			.max(GOTIFY_PRIORITY.MAXIMUM)
			.optional()
			.meta({ description: `Priority, default ${GOTIFY_PRIORITY.DEFAULT}` }),
		decoration,
	})
);

export const ntfyChannelSchema = contract(
	'NtfyNotificationChannel',
	z.strictObject({
		type: z.literal(NotificationChannelType.NTFY),
		serverUrl: channelUrl.meta({ description: 'ntfy server URL' }),
		topic: requiredText.meta({ description: 'Topic to publish to' }),
		accessToken: optionalText.meta({ description: 'Access token' }),
		priority: z
			.int()
			.min(NTFY_PRIORITY.MINIMUM)
			.max(NTFY_PRIORITY.MAXIMUM)
			.optional()
			.meta({ description: `Priority, default ${NTFY_PRIORITY.DEFAULT}` }),
	})
);

export const mattermostChannelSchema = contract(
	'MattermostNotificationChannel',
	z.strictObject({
		type: z.literal(NotificationChannelType.MATTERMOST),
		webhookUrl,
		channel: optionalText.meta({ description: 'Channel to post to' }),
		username: optionalText.meta({ description: 'Name the posts appear under' }),
	})
);

export const pushoverChannelSchema = contract(
	'PushoverNotificationChannel',
	z
		.strictObject({
			type: z.literal(NotificationChannelType.PUSHOVER),
			userKey: requiredText.meta({ description: 'User or group key' }),
			apiToken: requiredText.meta({ description: 'Application API token' }),
			priority: z
				.int()
				.min(PUSHOVER_PRIORITY.MINIMUM)
				.max(PUSHOVER_PRIORITY.MAXIMUM)
				.optional()
				.meta({
					description: `Priority, default ${PUSHOVER_PRIORITY.DEFAULT}`,
				}),
			retry: z.int().min(PUSHOVER_RETRY_MINIMUM_SECONDS).nullish().meta({
				description: 'Seconds between retries of an emergency notification',
			}),
			expire: z
				.int()
				.min(PUSHOVER_EXPIRE_SECONDS.MINIMUM)
				.max(PUSHOVER_EXPIRE_SECONDS.MAXIMUM)
				.nullish()
				.meta({
					description: 'Seconds an emergency notification keeps retrying',
				}),
		})
		.refine(
			(channel) =>
				channel.priority !== PUSHOVER_PRIORITY.EMERGENCY ||
				(channel.retry != null && channel.expire != null),
			{ error: PUSHOVER_EMERGENCY_MESSAGE, path: ['retry'] }
		)
);

export const customChannelSchema = contract(
	'CustomNotificationChannel',
	z.strictObject({
		type: z.literal(NotificationChannelType.CUSTOM),
		endpoint: channelUrl.meta({
			description: 'URL the JSON payload is posted to',
		}),
		headers: z
			.record(z.string().trim().nonempty(), z.string())
			.refine(
				(headers) =>
					Object.keys(headers).length <= NOTIFICATION_CHANNEL_LIMITS.HEADERS_MAX
			)
			.optional()
			.meta({ description: 'Extra request headers' }),
	})
);

export const larkChannelSchema = contract(
	'LarkNotificationChannel',
	z.strictObject({
		type: z.literal(NotificationChannelType.LARK),
		webhookUrl,
	})
);

export const teamsChannelSchema = contract(
	'TeamsNotificationChannel',
	z.strictObject({
		type: z.literal(NotificationChannelType.TEAMS),
		webhookUrl,
	})
);

export const notificationChannelConfigSchema = contract(
	'NotificationChannelConfig',
	discriminatedContract('type', [
		slackChannelSchema,
		telegramChannelSchema,
		discordChannelSchema,
		emailChannelSchema,
		gotifyChannelSchema,
		ntfyChannelSchema,
		mattermostChannelSchema,
		pushoverChannelSchema,
		customChannelSchema,
		larkChannelSchema,
		teamsChannelSchema,
	])
);

export type NotificationChannelConfig = z.output<
	typeof notificationChannelConfigSchema
>;

export type NotificationChannelConfigOf<Type extends NotificationChannelType> =
	Extract<NotificationChannelConfig, { type: Type }>;
