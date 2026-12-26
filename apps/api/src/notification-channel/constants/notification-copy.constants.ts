/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const NotificationTone = {
	SUCCESS: 'success',
	FAILURE: 'failure',
	ALERT: 'alert',
} as const;

export type NotificationTone =
	(typeof NotificationTone)[keyof typeof NotificationTone];

export const TONE_STYLE: Readonly<
	Record<
		NotificationTone,
		{ discord: number; slack: string; slackIcon: string; lark: string }
	>
> = {
	[NotificationTone.SUCCESS]: {
		discord: 0x57f287,
		slack: '#00FF00',
		slackIcon: ':white_check_mark:',
		lark: 'green',
	},
	[NotificationTone.FAILURE]: {
		discord: 0xed4245,
		slack: '#FF0000',
		slackIcon: ':warning:',
		lark: 'red',
	},
	[NotificationTone.ALERT]: {
		discord: 0xff0000,
		slack: '#FF0000',
		slackIcon: ':warning:',
		lark: 'red',
	},
};

export const NOTIFICATION_EMOJI = {
	SUCCESS: '✅',
	WARNING: '⚠️',
	FAILED: '❌',
	TEST: '🤚',
	PROJECT: '🛠️',
	APPLICATION: '⚙️',
	ENVIRONMENT: '🌍',
	TYPE: '❔',
	STATUS: '❓',
	DATE: '📅',
	TIME: '⌚',
	CLOCK: '🕒',
	LINK: '🧷',
	URL: '🔗',
	DATABASE_NAME: '📂',
	VOLUME: '💾',
	SERVICE_TYPE: '🔧',
	SIZE: '📊',
	MACHINE: '🏷️',
	MESSAGE: '📜',
	ORGANIZATION: '🏢',
	BALANCE: '⏳',
} as const;

export const NOTIFICATION_STATUS = {
	SUCCESSFUL: 'Successful',
	FAILED: 'Failed',
} as const;

export const NOTIFICATION_FIELD = {
	PROJECT: 'Project',
	APPLICATION: 'Application',
	ENVIRONMENT: 'Environment',
	TYPE: 'Type',
	DATABASE: 'Database',
	DATABASE_NAME: 'Database Name',
	VOLUME_NAME: 'Volume Name',
	SERVICE_TYPE: 'Service Type',
	SCHEDULE: 'Schedule',
	BACKUP: 'Backup',
	LAST_BACKUP: 'Last Successful Backup',
	BACKUP_SIZE: 'Backup Size',
	MACHINE_NAME: 'Machine Name',
	CURRENT_VALUE: 'Current Value',
	THRESHOLD: 'Threshold',
	MESSAGE: 'Message',
	ORGANIZATION: 'Organization',
	DATE: 'Date',
	TIME: 'Time',
	STATUS: 'Type',
	ERROR: 'Error Message',
	ERROR_SHORT: 'Error',
	LINK: 'Link',
	DETAILS: 'Details',
} as const;

export const NOTIFICATION_FOOTER = {
	BUILD: 'Snapflow Build Notification',
	BACKUP: 'Snapflow Backup Notification',
	DATABASE_BACKUP: 'Snapflow Database Backup Notification',
	VOLUME_BACKUP: 'Snapflow Volume Backup Notification',
	MACHINE: 'Snapflow Machine Alert',
	SERVICE: 'Snapflow Service Notification',
	SCHEDULE: 'Snapflow Schedule Notification',
	BILLING: 'Snapflow Billing Notification',
	TEST: 'Snapflow Test Notification',
} as const;

export const NOTIFICATION_LINK_LABEL = {
	BUILD: 'View Build Details',
	SCHEDULE: 'View Schedule',
	BACKUP: 'View Backups',
	LOGS: 'View Service Logs',
	MACHINE: 'View Machine',
} as const;

export const NTFY_TAG = {
	SUCCESS: 'white_check_mark',
	WARNING: 'warning',
	FAILED: 'x',
	NONE: '',
} as const;

export const NOTIFICATION_TEST = {
	TITLE: 'Test Notification',
	MESSAGE: 'Hi, From Snapflow 👋',
	EMAIL_SUBJECT: 'Test Email',
} as const;

export const ERROR_TRUNCATION = {
	DISCORD: 800,
	GOTIFY: 3_000,
	LARK: 800,
	MATTERMOST: 3_000,
	SLACK: 2_000,
	TEAMS: 500,
	TELEGRAM: 3_000,
	ELLIPSIS: '…',
} as const;

export const PUSHOVER_LIMITS = {
	TITLE: 250,
	MESSAGE: 1_024,
	URL: 512,
	URL_TITLE: 100,
} as const;

export const NTFY_MESSAGE_MAXIMUM_BYTES = 4_096;

export const DISCORD_DECORATION = {
	TITLE: '>',
	TEST_SEPARATOR: ' -',
} as const;

export const TEAMS_CARD = {
	SCHEMA: 'http://adaptivecards.io/schemas/adaptive-card.json',
	VERSION: '1.4',
	CONTENT_TYPE: 'application/vnd.microsoft.card.adaptive',
} as const;

export const LARK_CARD = {
	SCHEMA: '2.0',
	PADDING: '12px 12px 12px 12px',
	COLUMN_COUNT: 2,
	BUTTON_PRIMARY: 'primary',
	BUTTON_DANGER: 'danger',
} as const;

export const MATTERMOST_DEFAULT_USERNAME = 'Snapflow';

export const MATTERMOST_CHANNEL_PREFIX = '#';

export const PERCENT_FRACTION_DIGITS = 2;

export const NOTIFICATION_DATE_FORMAT = new Intl.DateTimeFormat('en-US', {
	dateStyle: 'medium',
	timeZone: 'UTC',
});

export const NOTIFICATION_TIME_FORMAT = new Intl.DateTimeFormat('en-US', {
	timeStyle: 'long',
	timeZone: 'UTC',
});

export const NOTIFICATION_DATE_TIME_FORMAT = new Intl.DateTimeFormat('en-US', {
	dateStyle: 'medium',
	timeStyle: 'long',
	timeZone: 'UTC',
});
