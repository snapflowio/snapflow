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
import { NOTIFICATION_PROVIDER_URL } from '../../constants/notification-channel.constants';
import {
	ERROR_TRUNCATION,
	NOTIFICATION_FIELD,
} from '../../constants/notification-copy.constants';
import type {
	ChannelRequest,
	NotificationContent,
} from '../../types/notification-content.types';
import {
	dateFields,
	escapeMarkup,
	heading,
	jsonRequest,
} from './render-request.util';

const TELEGRAM_PARSE_MODE = 'HTML';
const HIGH_SURROGATE = { MINIMUM: 0xd800, MAXIMUM: 0xdbff } as const;
const ENTITY_START = '&';
const ENTITY_END = ';';

function isHighSurrogate(code: number): boolean {
	return code >= HIGH_SURROGATE.MINIMUM && code <= HIGH_SURROGATE.MAXIMUM;
}

export function formatTelegramErrorMessage(errorMessage: string): string {
	const escaped = escapeMarkup(errorMessage);
	if (escaped.length <= ERROR_TRUNCATION.TELEGRAM) return escaped;
	let end: number = ERROR_TRUNCATION.TELEGRAM;
	const entityStart = escaped.lastIndexOf(ENTITY_START, end);
	if (entityStart !== -1 && escaped.indexOf(ENTITY_END, entityStart) >= end) {
		end = entityStart;
	}
	if (end > 0 && isHighSurrogate(escaped.charCodeAt(end - 1))) end -= 1;
	return `${escaped.substring(0, end)}${ERROR_TRUNCATION.ELLIPSIS}`;
}

function telegramText(content: NotificationContent): string {
	if (content.message) return escapeMarkup(content.message);
	const lines = [...content.fields, ...dateFields(content)].map(
		(field) => `<b>${field.name}:</b> ${escapeMarkup(field.value)}`
	);
	const error = content.errorMessage
		? `\n\n<b>${NOTIFICATION_FIELD.ERROR_SHORT}:</b>\n<pre>${formatTelegramErrorMessage(content.errorMessage)}</pre>`
		: '';
	return `<b>${escapeMarkup(heading(content))}</b>\n\n${lines.join('\n')}${error}`;
}

export function telegramRequest(
	config: NotificationChannelConfigOf<NotificationChannelType.TELEGRAM>,
	content: NotificationContent
): ChannelRequest {
	return jsonRequest(
		`${NOTIFICATION_PROVIDER_URL.TELEGRAM_API}/bot${config.botToken}/sendMessage`,
		{
			chat_id: config.chatId,
			message_thread_id: config.messageThreadId,
			text: telegramText(content),
			parse_mode: TELEGRAM_PARSE_MODE,
			disable_web_page_preview: true,
			reply_markup: content.link
				? {
						inline_keyboard: [
							[{ text: content.link.label, url: content.link.url }],
						],
					}
				: undefined,
		}
	);
}
