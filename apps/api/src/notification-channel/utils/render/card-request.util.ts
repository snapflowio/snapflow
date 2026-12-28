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
	LARK_CARD,
	NOTIFICATION_EMOJI,
	NOTIFICATION_FIELD,
	NotificationTone,
	TEAMS_CARD,
	TONE_STYLE,
} from '../../constants/notification-copy.constants';
import type {
	ChannelRequest,
	NotificationContent,
	NotificationField,
} from '../../types/notification-content.types';
import { formatDateTime, truncate } from '../content/content-format.util';
import { heading, jsonRequest } from './render-request.util';

const LARK_MESSAGE_TYPE = 'interactive';
const TEAMS_MESSAGE_TYPE = 'message';
const TEAMS_OPEN_URL = 'Action.OpenUrl';

function cardFields(
	content: NotificationContent,
	errorLimit: number
): NotificationField[] {
	if (content.message) {
		return [
			{
				name: NOTIFICATION_FIELD.MESSAGE,
				value: content.message,
				emoji: NOTIFICATION_EMOJI.MESSAGE,
			},
		];
	}
	return [
		...content.fields,
		{
			name: NOTIFICATION_FIELD.DATE,
			value: formatDateTime(content.occurredAt),
			emoji: NOTIFICATION_EMOJI.DATE,
		},
		...(content.errorMessage
			? [
					{
						name: NOTIFICATION_FIELD.ERROR_SHORT,
						value: truncate(content.errorMessage, errorLimit),
						emoji: NOTIFICATION_EMOJI.WARNING,
					},
				]
			: []),
	];
}

export function teamsRequest(
	config: NotificationChannelConfigOf<NotificationChannelType.TEAMS>,
	content: NotificationContent
): ChannelRequest {
	const facts = cardFields(content, ERROR_TRUNCATION.TEAMS);
	return jsonRequest(config.webhookUrl, {
		type: TEAMS_MESSAGE_TYPE,
		attachments: [
			{
				contentType: TEAMS_CARD.CONTENT_TYPE,
				content: {
					type: 'AdaptiveCard',
					$schema: TEAMS_CARD.SCHEMA,
					version: TEAMS_CARD.VERSION,
					body: [
						{
							type: 'TextBlock',
							text: heading(content),
							size: 'Medium',
							weight: 'Bolder',
							wrap: true,
						},
						{
							type: 'FactSet',
							facts: facts.map((fact) => ({
								title: fact.name,
								value: fact.value,
							})),
						},
					],
					...(content.link
						? {
								actions: [
									{
										type: TEAMS_OPEN_URL,
										title: content.link.label,
										url: content.link.url,
									},
								],
							}
						: {}),
				},
			},
		],
	});
}

function larkColumn(fields: readonly NotificationField[]) {
	return {
		tag: 'column',
		width: 'weighted',
		weight: 1,
		vertical_align: 'top',
		elements: fields.map((field) => ({
			tag: 'markdown',
			content: `**${field.name}:**\n${field.value}`,
			text_align: 'left',
			text_size: 'normal_v2',
		})),
	};
}

function larkButton(content: NotificationContent) {
	if (!content.link) return [];
	return [
		{
			tag: 'button',
			text: { tag: 'plain_text', content: content.link.label },
			type:
				content.tone === NotificationTone.SUCCESS
					? LARK_CARD.BUTTON_PRIMARY
					: LARK_CARD.BUTTON_DANGER,
			width: 'default',
			size: 'medium',
			behaviors: [{ type: 'open_url', default_url: content.link.url }],
		},
	];
}

export function larkRequest(
	config: NotificationChannelConfigOf<NotificationChannelType.LARK>,
	content: NotificationContent
): ChannelRequest {
	const fields = cardFields(content, ERROR_TRUNCATION.LARK);
	const columns = Array.from({ length: LARK_CARD.COLUMN_COUNT }, (_, column) =>
		larkColumn(
			fields.filter(
				(_field, index) => index % LARK_CARD.COLUMN_COUNT === column
			)
		)
	);
	return jsonRequest(config.webhookUrl, {
		msg_type: LARK_MESSAGE_TYPE,
		card: {
			schema: LARK_CARD.SCHEMA,
			config: { update_multi: true },
			header: {
				title: { tag: 'plain_text', content: heading(content) },
				template: TONE_STYLE[content.tone].lark,
				padding: LARK_CARD.PADDING,
			},
			body: {
				direction: 'vertical',
				padding: LARK_CARD.PADDING,
				elements: [{ tag: 'column_set', columns }, ...larkButton(content)],
			},
		},
	});
}

export function customRequest(
	config: NotificationChannelConfigOf<NotificationChannelType.CUSTOM>,
	content: NotificationContent
): ChannelRequest {
	return jsonRequest(config.endpoint, content.custom, config.headers);
}
