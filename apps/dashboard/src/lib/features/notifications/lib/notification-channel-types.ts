/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { NotificationChannelType } from '@snapflow/api-client';
import {
	GOTIFY_PRIORITY,
	NTFY_PRIORITY,
	PUSHOVER_EXPIRE_SECONDS,
	PUSHOVER_PRIORITY,
	PUSHOVER_RETRY_MINIMUM_SECONDS,
} from '@snapflow/schemas/notification-channel/constants/notification-channel.constants';
import type { IconComponent } from '#lib/components/icons/icon-component.ts';
import BellRing from '~icons/keyline-icons/bell-ring-two-tone';
import Bell from '~icons/keyline-icons/bell-two-tone';
import Bird from '~icons/keyline-icons/bird-two-tone';
import Hash from '~icons/keyline-icons/hash-two-tone';
import Mail from '~icons/keyline-icons/mail-two-tone';
import MessageSquare from '~icons/keyline-icons/message-square-two-tone';
import MessageIcon from '~icons/keyline-icons/message-two-tone';
import Send from '~icons/keyline-icons/send-two-tone';
import Smartphone from '~icons/keyline-icons/smartphone-two-tone';
import Users from '~icons/keyline-icons/users-two-tone';
import Webhook from '~icons/keyline-icons/webhook-two-tone';
import type { NotificationTextField } from './notification-channel-form.ts';

export interface NotificationFieldSpec {
	name: NotificationTextField;
	label: string;
	placeholder?: string;
	hint?: string;
	secret?: boolean;
	optional?: boolean;
	emergencyOnly?: boolean;
}

interface NotificationTypeSpec {
	label: string;
	icon: IconComponent;
	fields: readonly NotificationFieldSpec[];
	decoration?: boolean;
	headers?: boolean;
	recipients?: boolean;
}

function webhookField(placeholder: string): NotificationFieldSpec {
	return {
		name: 'webhookUrl',
		label: 'Webhook URL',
		placeholder,
		secret: true,
	};
}

export const NOTIFICATION_TYPE_SPECS: Readonly<
	Record<NotificationChannelType, NotificationTypeSpec>
> = {
	[NotificationChannelType.Slack]: {
		label: 'Slack',
		icon: Hash,
		fields: [
			webhookField(
				'https://hooks.slack.com/services/T00000000/B00000000/XXXXXXXX'
			),
			{
				name: 'channel',
				label: 'Channel',
				placeholder: 'Channel',
				optional: true,
			},
		],
	},
	[NotificationChannelType.Telegram]: {
		label: 'Telegram',
		icon: Send,
		fields: [
			{
				name: 'botToken',
				label: 'Bot token',
				placeholder: '123456789:ABC...',
				secret: true,
			},
			{ name: 'chatId', label: 'Chat ID', placeholder: '123456789' },
			{
				name: 'messageThreadId',
				label: 'Message thread ID',
				placeholder: '11',
				hint: 'Use it when you want to send notifications to a specific topic in a group.',
				optional: true,
			},
		],
	},
	[NotificationChannelType.Discord]: {
		label: 'Discord',
		icon: MessageIcon,
		fields: [
			webhookField(
				'https://discord.com/api/webhooks/123456789/ABCDEFGHIJKLMNOPQRSTUVWXYZ'
			),
		],
		decoration: true,
	},
	[NotificationChannelType.Email]: {
		label: 'Email',
		icon: Mail,
		fields: [],
		recipients: true,
	},
	[NotificationChannelType.Lark]: {
		label: 'Lark',
		icon: Bird,
		fields: [
			webhookField('https://open.larksuite.com/open-apis/bot/v2/hook/xxxxxxxx'),
		],
	},
	[NotificationChannelType.Teams]: {
		label: 'Teams',
		icon: Users,
		fields: [webhookField('https://xxx.webhook.office.com/webhookb2/...')],
	},
	[NotificationChannelType.Gotify]: {
		label: 'Gotify',
		icon: Bell,
		fields: [
			{
				name: 'serverUrl',
				label: 'Server URL',
				placeholder: 'https://gotify.example.com',
			},
			{
				name: 'appToken',
				label: 'App token',
				placeholder: 'AzxcvbnmKjhgfdsa...',
				secret: true,
			},
			{
				name: 'priority',
				label: 'Priority',
				placeholder: String(GOTIFY_PRIORITY.DEFAULT),
				hint: `Message priority (${GOTIFY_PRIORITY.MINIMUM}-${GOTIFY_PRIORITY.MAXIMUM}, default: ${GOTIFY_PRIORITY.DEFAULT})`,
				optional: true,
			},
		],
		decoration: true,
	},
	[NotificationChannelType.Ntfy]: {
		label: 'ntfy',
		icon: BellRing,
		fields: [
			{
				name: 'serverUrl',
				label: 'Server URL',
				placeholder: 'https://ntfy.sh',
			},
			{ name: 'topic', label: 'Topic', placeholder: 'deployments' },
			{
				name: 'accessToken',
				label: 'Access token',
				placeholder: 'AzxcvbnmKjhgfdsa...',
				hint: 'Leave blank for public topics.',
				secret: true,
				optional: true,
			},
			{
				name: 'priority',
				label: 'Priority',
				placeholder: String(NTFY_PRIORITY.DEFAULT),
				hint: `Message priority (${NTFY_PRIORITY.MINIMUM}-${NTFY_PRIORITY.MAXIMUM}, default: ${NTFY_PRIORITY.DEFAULT})`,
				optional: true,
			},
		],
	},
	[NotificationChannelType.Mattermost]: {
		label: 'Mattermost',
		icon: MessageSquare,
		fields: [
			webhookField('https://your-mattermost.com/hooks/xxx-generatedkey-xxx'),
			{
				name: 'channel',
				label: 'Channel',
				placeholder: 'deployments',
				hint: 'Channel to post to (without #).',
				optional: true,
			},
			{
				name: 'username',
				label: 'Username',
				placeholder: 'Snapflow',
				hint: 'Display name for the webhook.',
				optional: true,
			},
		],
	},
	[NotificationChannelType.Pushover]: {
		label: 'Pushover',
		icon: Smartphone,
		fields: [
			{
				name: 'userKey',
				label: 'User key',
				placeholder: 'ub3de9kl2q...',
				secret: true,
			},
			{
				name: 'apiToken',
				label: 'API token',
				placeholder: 'a3d9k2q7m4...',
				secret: true,
			},
			{
				name: 'priority',
				label: 'Priority',
				placeholder: String(PUSHOVER_PRIORITY.DEFAULT),
				hint: `Message priority (${PUSHOVER_PRIORITY.MINIMUM} to ${PUSHOVER_PRIORITY.MAXIMUM}, default: ${PUSHOVER_PRIORITY.DEFAULT}, emergency: ${PUSHOVER_PRIORITY.EMERGENCY})`,
				optional: true,
			},
			{
				name: 'retry',
				label: 'Retry (seconds)',
				placeholder: String(PUSHOVER_RETRY_MINIMUM_SECONDS),
				hint: `How often (in seconds) to retry. Minimum ${PUSHOVER_RETRY_MINIMUM_SECONDS} seconds.`,
				emergencyOnly: true,
			},
			{
				name: 'expire',
				label: 'Expire (seconds)',
				placeholder: String(PUSHOVER_EXPIRE_SECONDS.MAXIMUM),
				hint: `How long to keep retrying (max ${PUSHOVER_EXPIRE_SECONDS.MAXIMUM} seconds / 3 hours).`,
				emergencyOnly: true,
			},
		],
	},
	[NotificationChannelType.Custom]: {
		label: 'Webhook',
		icon: Webhook,
		fields: [
			{
				name: 'endpoint',
				label: 'Webhook URL',
				placeholder: 'https://api.example.com/webhook',
				hint: 'The URL where POST requests will be sent with notification data.',
			},
		],
		headers: true,
	},
};

const EMERGENCY_PRIORITY = String(PUSHOVER_PRIORITY.EMERGENCY);

export function visibleNotificationFields(
	type: NotificationChannelType,
	priority: string
): readonly NotificationFieldSpec[] {
	return NOTIFICATION_TYPE_SPECS[type].fields.filter(
		({ emergencyOnly }) =>
			!emergencyOnly || priority.trim() === EMERGENCY_PRIORITY
	);
}

export const NOTIFICATION_TYPE_OPTIONS = (
	[
		NotificationChannelType.Slack,
		NotificationChannelType.Telegram,
		NotificationChannelType.Discord,
		NotificationChannelType.Lark,
		NotificationChannelType.Teams,
		NotificationChannelType.Email,
		NotificationChannelType.Gotify,
		NotificationChannelType.Ntfy,
		NotificationChannelType.Mattermost,
		NotificationChannelType.Pushover,
		NotificationChannelType.Custom,
	] as const
).map((value) => ({
	value,
	title: NOTIFICATION_TYPE_SPECS[value].label,
	icon: NOTIFICATION_TYPE_SPECS[value].icon,
}));
