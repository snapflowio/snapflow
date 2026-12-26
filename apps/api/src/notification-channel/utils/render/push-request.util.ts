/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	DECORATION_DEFAULT,
	GOTIFY_PRIORITY,
	NTFY_PRIORITY,
	PUSHOVER_PRIORITY,
} from '@snapflow/schemas/notification-channel/constants/notification-channel.constants';
import type { NotificationChannelType } from '@snapflow/schemas/notification-channel/enums/notification-channel-type.enum';
import type { NotificationChannelConfigOf } from '@snapflow/schemas/notification-channel/schemas/notification-channel-config.schema';
import {
	NOTIFICATION_CONTENT_TYPE,
	NOTIFICATION_HEADER,
	NOTIFICATION_PROVIDER_URL,
} from '../../constants/notification-channel.constants';
import {
	ERROR_TRUNCATION,
	NOTIFICATION_EMOJI,
	NOTIFICATION_FIELD,
	NTFY_MESSAGE_MAXIMUM_BYTES,
	PUSHOVER_LIMITS,
} from '../../constants/notification-copy.constants';
import type {
	ChannelRequest,
	NotificationContent,
} from '../../types/notification-content.types';
import {
	formatDateTime,
	truncate,
	truncateToBytes,
} from '../content/content-format.util';
import { jsonRequest, plainLines, serverEndpoint } from './render-request.util';

const GOTIFY_MESSAGE_PATH = 'message';
const GOTIFY_DISPLAY_EXTRA = 'client::display';
const BEARER_PREFIX = 'Bearer ';

type GotifyConfig = NotificationChannelConfigOf<NotificationChannelType.GOTIFY>;

function gotifyMessage(
	content: NotificationContent,
	decorate: (decoration: string, text: string) => string
): string {
	const lines = content.fields.map((field) =>
		decorate(field.emoji, `${field.name}: ${field.value}`)
	);
	lines.push(
		decorate(
			NOTIFICATION_EMOJI.CLOCK,
			`${NOTIFICATION_FIELD.DATE}: ${formatDateTime(content.occurredAt)}`
		)
	);
	if (content.errorMessage) {
		lines.push(
			decorate(
				NOTIFICATION_EMOJI.WARNING,
				`${NOTIFICATION_FIELD.ERROR_SHORT}:\n${truncate(content.errorMessage, ERROR_TRUNCATION.GOTIFY, ERROR_TRUNCATION.ELLIPSIS)}`
			)
		);
	}
	if (content.link) {
		lines.push(
			decorate(
				NOTIFICATION_EMOJI.URL,
				`${content.link.label}:\n${content.link.url}`
			)
		);
	}
	return lines.join('');
}

export function gotifyRequest(
	config: GotifyConfig,
	content: NotificationContent
): ChannelRequest {
	const decorate = (decoration: string, text: string) =>
		`${(config.decoration ?? DECORATION_DEFAULT) ? decoration : ''} ${text}\n`;
	return jsonRequest(
		serverEndpoint(config.serverUrl, GOTIFY_MESSAGE_PATH),
		{
			title: content.message
				? content.title
				: decorate(content.emoji, content.title),
			message: content.message ?? gotifyMessage(content, decorate),
			priority: config.priority ?? GOTIFY_PRIORITY.DEFAULT,
			extras: {
				[GOTIFY_DISPLAY_EXTRA]: {
					contentType: NOTIFICATION_CONTENT_TYPE.TEXT,
				},
			},
		},
		{ [NOTIFICATION_HEADER.GOTIFY_KEY]: config.appToken }
	);
}

export function ntfyRequest(
	config: NotificationChannelConfigOf<NotificationChannelType.NTFY>,
	content: NotificationContent
): ChannelRequest {
	const headers: Record<string, string> = {
		[NOTIFICATION_HEADER.CONTENT_TYPE]: NOTIFICATION_CONTENT_TYPE.TEXT,
		[NOTIFICATION_HEADER.NTFY_PRIORITY]: String(
			config.priority ?? NTFY_PRIORITY.DEFAULT
		),
		[NOTIFICATION_HEADER.NTFY_TITLE]: content.title,
	};
	if (config.accessToken) {
		headers[NOTIFICATION_HEADER.AUTHORIZATION] =
			`${BEARER_PREFIX}${config.accessToken}`;
	}
	if (content.ntfyTags)
		headers[NOTIFICATION_HEADER.NTFY_TAGS] = content.ntfyTags;
	if (content.link) {
		headers[NOTIFICATION_HEADER.NTFY_ACTIONS] =
			`view, ${content.link.label}, ${content.link.url}, clear=true;`;
	}
	return {
		url: serverEndpoint(config.serverUrl, config.topic),
		headers,
		body: truncateToBytes(
			content.message ?? plainLines(content, true),
			NTFY_MESSAGE_MAXIMUM_BYTES
		),
	};
}

export function pushoverRequest(
	config: NotificationChannelConfigOf<NotificationChannelType.PUSHOVER>,
	content: NotificationContent
): ChannelRequest {
	const priority = config.priority ?? PUSHOVER_PRIORITY.DEFAULT;
	const form = new URLSearchParams({
		token: config.apiToken,
		user: config.userKey,
		title: truncate(content.title, PUSHOVER_LIMITS.TITLE),
		message: truncate(
			content.message ?? plainLines(content, false),
			PUSHOVER_LIMITS.MESSAGE
		),
		priority: String(priority),
	});
	if (content.link && content.link.url.length <= PUSHOVER_LIMITS.URL) {
		form.append('url', content.link.url);
		form.append(
			'url_title',
			truncate(content.link.label, PUSHOVER_LIMITS.URL_TITLE)
		);
	}
	if (
		priority === PUSHOVER_PRIORITY.EMERGENCY &&
		config.retry != null &&
		config.expire != null
	) {
		form.append('retry', String(config.retry));
		form.append('expire', String(config.expire));
	}
	return {
		url: NOTIFICATION_PROVIDER_URL.PUSHOVER_MESSAGES,
		headers: {
			[NOTIFICATION_HEADER.CONTENT_TYPE]: NOTIFICATION_CONTENT_TYPE.FORM,
		},
		body: form.toString(),
	};
}
