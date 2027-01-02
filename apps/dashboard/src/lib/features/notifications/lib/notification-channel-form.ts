/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type CreateNotificationChannel,
	type NotificationChannel,
	type NotificationChannelConfig,
	NotificationChannelType,
	type NotificationEvent,
} from '@snapflow/api-client';
import {
	DECORATION_DEFAULT,
	NOTIFICATION_CHANNEL_LIMITS,
	PUSHOVER_PRIORITY,
} from '@snapflow/schemas/notification-channel/constants/notification-channel.constants';
import { notificationChannelConfigSchema } from '@snapflow/schemas/notification-channel/schemas/notification-channel-config.schema';
import * as z from 'zod';
import {
	keyValueEntries,
	keyValueRecord,
	keyValueRowsSchema,
} from '#lib/components/form/key-value-rows.ts';
import type { ConfirmCopy } from '#lib/components/ui/modal/confirm.ts';
import { toOptionalNumber } from '#lib/utils/format.ts';
import {
	enabledNotificationEvents,
	NOTIFICATION_EVENTS,
	notificationEventLabel,
} from './notification-channel-events.ts';
import { visibleNotificationFields } from './notification-channel-types.ts';

const EMPTY_TEXT_FIELDS = {
	webhookUrl: '',
	channel: '',
	username: '',
	botToken: '',
	chatId: '',
	messageThreadId: '',
	serverUrl: '',
	appToken: '',
	topic: '',
	accessToken: '',
	priority: '',
	userKey: '',
	apiToken: '',
	retry: '',
	expire: '',
	endpoint: '',
} as const;

export type NotificationTextField = keyof typeof EMPTY_TEXT_FIELDS;

const TEXT_FIELDS = Object.keys(EMPTY_TEXT_FIELDS).filter(
	(name): name is NotificationTextField =>
		Object.hasOwn(EMPTY_TEXT_FIELDS, name)
);

function eachNotificationEvent<TValue>(
	eventValue: (event: NotificationEvent) => TValue
): Record<NotificationEvent, TValue> {
	return Object.fromEntries(
		NOTIFICATION_EVENTS.map(({ name }) => [name, eventValue(name)])
	) as Record<NotificationEvent, TValue>;
}

const formFields = z.object({
	name: z
		.string()
		.trim()
		.min(1, 'Name is required')
		.max(NOTIFICATION_CHANNEL_LIMITS.NAME_MAX_LENGTH),
	type: z.enum(NotificationChannelType),
	webhookUrl: z.string(),
	channel: z.string(),
	username: z.string(),
	botToken: z.string(),
	chatId: z.string(),
	messageThreadId: z.string(),
	serverUrl: z.string(),
	appToken: z.string(),
	topic: z.string(),
	accessToken: z.string(),
	priority: z.string(),
	userKey: z.string(),
	apiToken: z.string(),
	retry: z.string(),
	expire: z.string(),
	endpoint: z.string(),
	decoration: z.boolean(),
	headers: keyValueRowsSchema('header'),
	toAddresses: z.array(z.string()),
	...eachNotificationEvent(() => z.boolean()),
});

export type NotificationFormValues = z.output<typeof formFields>;

function optionalText(value: string): string | undefined {
	return value.trim() || undefined;
}

function channelConfig(
	value: NotificationFormValues
): NotificationChannelConfig {
	const { type, webhookUrl, decoration } = value;
	const priority = toOptionalNumber(value.priority);
	switch (type) {
		case NotificationChannelType.Slack:
			return { type, webhookUrl, channel: optionalText(value.channel) };
		case NotificationChannelType.Telegram:
			return {
				type,
				botToken: value.botToken,
				chatId: value.chatId,
				messageThreadId: optionalText(value.messageThreadId),
			};
		case NotificationChannelType.Discord:
			return { type, webhookUrl, decoration };
		case NotificationChannelType.Email:
			return { type, toAddresses: value.toAddresses };
		case NotificationChannelType.Gotify:
			return {
				type,
				serverUrl: value.serverUrl,
				appToken: value.appToken,
				priority,
				decoration,
			};
		case NotificationChannelType.Ntfy:
			return {
				type,
				serverUrl: value.serverUrl,
				topic: value.topic,
				accessToken: optionalText(value.accessToken),
				priority,
			};
		case NotificationChannelType.Mattermost:
			return {
				type,
				webhookUrl,
				channel: optionalText(value.channel),
				username: optionalText(value.username),
			};
		case NotificationChannelType.Pushover:
			return {
				type,
				userKey: value.userKey,
				apiToken: value.apiToken,
				priority,
				...(priority === PUSHOVER_PRIORITY.EMERGENCY && {
					retry: toOptionalNumber(value.retry),
					expire: toOptionalNumber(value.expire),
				}),
			};
		case NotificationChannelType.Custom:
			return {
				type,
				endpoint: value.endpoint,
				headers: keyValueRecord(value.headers),
			};
		case NotificationChannelType.Lark:
		case NotificationChannelType.Teams:
			return { type, webhookUrl };
	}
}

export const notificationFormSchema = formFields.superRefine(
	(value, context) => {
		const blank = visibleNotificationFields(value.type, value.priority).filter(
			({ name, optional }) => !(optional || value[name].trim())
		);
		for (const { name, label } of blank) {
			context.addIssue({
				code: 'custom',
				path: [name],
				message: `${label} is required`,
			});
		}
		if (blank.length > 0) return;
		const parsed = notificationChannelConfigSchema.safeParse(
			channelConfig(value)
		);
		for (const { path, message } of parsed.error?.issues ?? []) {
			context.addIssue({ code: 'custom', path: path.slice(0, 1), message });
		}
	}
);

export function notificationFormValues(
	channel: NotificationChannel | null
): NotificationFormValues {
	const config = channel?.channel;
	const stored = new Map(Object.entries(config ?? {}));
	const texts = { ...EMPTY_TEXT_FIELDS } as Record<
		NotificationTextField,
		string
	>;
	for (const name of TEXT_FIELDS) texts[name] = String(stored.get(name) ?? '');
	return {
		...texts,
		name: channel?.name ?? '',
		type: channel?.type ?? NotificationChannelType.Slack,
		decoration:
			(config && 'decoration' in config ? config.decoration : undefined) ??
			DECORATION_DEFAULT,
		headers: keyValueEntries(
			(config && 'headers' in config ? config.headers : undefined) ?? {}
		),
		toAddresses: config && 'toAddresses' in config ? config.toAddresses : [],
		...eachNotificationEvent((event) => channel?.[event] ?? false),
	};
}

export function notificationBody(
	value: NotificationFormValues
): CreateNotificationChannel {
	return {
		name: value.name.trim(),
		channel: channelConfig(value),
		...eachNotificationEvent((event) => value[event]),
	};
}

export function notificationEventsLabel(channel: NotificationChannel): string {
	const enabled = enabledNotificationEvents(channel);
	return enabled.length > 0
		? enabled.map(notificationEventLabel).join(', ')
		: 'No events';
}

export function deleteNotificationCopy(
	channel: NotificationChannel
): ConfirmCopy {
	return {
		title: 'Delete notification',
		text: [
			'Are you sure you want to delete ',
			{ text: channel.name, bold: true },
			' and its delivery log? ',
			{ text: 'This action cannot be undone.', error: true },
		],
		confirmLabel: 'Delete notification',
	};
}
