/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import { DECORATION_DEFAULT } from '@snapflow/schemas/notification-channel/constants/notification-channel.constants';
import type { NotificationChannelType } from '@snapflow/schemas/notification-channel/enums/notification-channel-type.enum';
import type { NotificationChannelConfigOf } from '@snapflow/schemas/notification-channel/schemas/notification-channel-config.schema';
import {
	DISCORD_DECORATION,
	ERROR_TRUNCATION,
	NOTIFICATION_EMOJI,
	NOTIFICATION_FIELD,
	TONE_STYLE,
} from '../../constants/notification-copy.constants';
import type {
	ChannelRequest,
	NotificationContent,
} from '../../types/notification-content.types';
import { truncate } from '../content/content-format.util';
import { jsonRequest } from './render-request.util';

const DISCORD_TIMESTAMP_STYLE = { DATE: 'D', TIME: 't' } as const;

type DiscordConfig =
	NotificationChannelConfigOf<NotificationChannelType.DISCORD>;

function decorator(config: DiscordConfig) {
	return (decoration: string, text: string) =>
		`${(config.decoration ?? DECORATION_DEFAULT) ? decoration : ''} ${text}`.trim();
}

function code(text: string): string {
	return `\`${text}\``;
}

function eventFields(content: NotificationContent, config: DiscordConfig) {
	const decorate = decorator(config);
	const unix = Math.floor(
		content.occurredAt.getTime() / MILLISECONDS_PER_SECOND
	);
	const inline = (emoji: string, name: string, value: string) => ({
		name: decorate(code(emoji), name),
		value,
		inline: true,
	});
	return [
		...content.fields.map((field) =>
			inline(field.emoji, field.name, field.value)
		),
		inline(
			NOTIFICATION_EMOJI.DATE,
			NOTIFICATION_FIELD.DATE,
			`<t:${unix}:${DISCORD_TIMESTAMP_STYLE.DATE}>`
		),
		inline(
			NOTIFICATION_EMOJI.TIME,
			NOTIFICATION_FIELD.TIME,
			`<t:${unix}:${DISCORD_TIMESTAMP_STYLE.TIME}>`
		),
		...(content.status
			? [
					inline(
						NOTIFICATION_EMOJI.STATUS,
						NOTIFICATION_FIELD.STATUS,
						content.status
					),
				]
			: []),
		...(content.errorMessage
			? [
					{
						name: decorate(
							code(NOTIFICATION_EMOJI.WARNING),
							NOTIFICATION_FIELD.ERROR
						),
						value: `\`\`\`${truncate(content.errorMessage, ERROR_TRUNCATION.DISCORD)}\`\`\``,
					},
				]
			: []),
		...(content.link
			? [
					{
						name: decorate(
							code(NOTIFICATION_EMOJI.LINK),
							NOTIFICATION_FIELD.LINK
						),
						value: `[${content.link.label}](${content.link.url})`,
					},
				]
			: []),
	];
}

export function discordRequest(
	config: DiscordConfig,
	content: NotificationContent
): ChannelRequest {
	const decorate = decorator(config);
	if (content.message) {
		return jsonRequest(config.webhookUrl, {
			embeds: [
				{
					title: decorate(
						DISCORD_DECORATION.TITLE,
						`${code(content.emoji)}${DISCORD_DECORATION.TEST_SEPARATOR} ${content.title}`
					),
					description: decorate(DISCORD_DECORATION.TITLE, content.message),
				},
			],
		});
	}
	return jsonRequest(config.webhookUrl, {
		embeds: [
			{
				title: decorate(
					DISCORD_DECORATION.TITLE,
					`${code(content.emoji)} ${content.title}`
				),
				color: TONE_STYLE[content.tone].discord,
				fields: eventFields(content, config),
				timestamp: content.occurredAt.toISOString(),
				footer: { text: content.footer },
			},
		],
	});
}
