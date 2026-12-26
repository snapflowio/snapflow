/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	NOTIFICATION_CONTENT_TYPE,
	NOTIFICATION_HEADER,
} from '../../constants/notification-channel.constants';
import {
	NOTIFICATION_EMOJI,
	NOTIFICATION_FIELD,
} from '../../constants/notification-copy.constants';
import type {
	ChannelRequest,
	NotificationContent,
	NotificationField,
} from '../../types/notification-content.types';
import {
	formatDate,
	formatDateTime,
	formatTime,
} from '../content/content-format.util';

const TRAILING_SLASHES = /\/+$/;
const MARKUP_ESCAPES: Readonly<Record<string, string>> = {
	'&': '&amp;',
	'<': '&lt;',
	'>': '&gt;',
};
const MARKUP_SPECIAL = /[&<>]/g;

export function escapeMarkup(text: string): string {
	return text.replace(
		MARKUP_SPECIAL,
		(character) => MARKUP_ESCAPES[character] ?? character
	);
}

export function jsonRequest(
	url: string,
	payload: unknown,
	headers: Readonly<Record<string, string>> = {}
): ChannelRequest {
	return {
		url,
		headers: {
			[NOTIFICATION_HEADER.CONTENT_TYPE]: NOTIFICATION_CONTENT_TYPE.JSON,
			...headers,
		},
		body: JSON.stringify(payload),
	};
}

export function serverEndpoint(serverUrl: string, path: string): string {
	return `${serverUrl.replace(TRAILING_SLASHES, '')}/${path}`;
}

export function heading(content: NotificationContent): string {
	return `${content.emoji} ${content.title}`;
}

export function dateFields(content: NotificationContent): NotificationField[] {
	return [
		{
			name: NOTIFICATION_FIELD.DATE,
			value: formatDate(content.occurredAt),
			emoji: NOTIFICATION_EMOJI.DATE,
		},
		{
			name: NOTIFICATION_FIELD.TIME,
			value: formatTime(content.occurredAt),
			emoji: NOTIFICATION_EMOJI.TIME,
		},
	];
}

export function plainLines(
	content: NotificationContent,
	withEmoji: boolean
): string {
	const prefix = (emoji: string) => (withEmoji ? emoji : '');
	const lines = content.fields.map(
		(field) => `${prefix(field.emoji)}${field.name}: ${field.value}`
	);
	lines.push(
		`${prefix(NOTIFICATION_EMOJI.CLOCK)}${NOTIFICATION_FIELD.DATE}: ${formatDateTime(content.occurredAt)}`
	);
	if (content.errorMessage) {
		lines.push(
			`${prefix(NOTIFICATION_EMOJI.WARNING)}${NOTIFICATION_FIELD.ERROR_SHORT}:\n${content.errorMessage}`
		);
	}
	return lines.join('\n');
}
