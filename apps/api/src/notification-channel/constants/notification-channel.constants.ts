/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { HttpStatus } from '@nestjs/common';

export const NOTIFICATION_CONCURRENT_EMAILS = 5;

export const NOTIFICATION_PERMANENT_STATUSES: ReadonlySet<number> = new Set([
	HttpStatus.UNAUTHORIZED,
	HttpStatus.NOT_FOUND,
	HttpStatus.GONE,
]);

export const NOTIFICATION_HEADER = {
	CONTENT_TYPE: 'content-type',
	USER_AGENT: 'user-agent',
	AUTHORIZATION: 'authorization',
	GOTIFY_KEY: 'x-gotify-key',
	NTFY_PRIORITY: 'x-priority',
	NTFY_TITLE: 'x-title',
	NTFY_TAGS: 'x-tags',
	NTFY_ACTIONS: 'x-actions',
} as const;

export const NOTIFICATION_CONTENT_TYPE = {
	JSON: 'application/json',
	FORM: 'application/x-www-form-urlencoded',
	TEXT: 'text/plain',
} as const;

export const NOTIFICATION_USER_AGENT = 'Snapflow-Notifications/1.0';

export const NOTIFICATION_PROVIDER_URL = {
	TELEGRAM_API: 'https://api.telegram.org',
	PUSHOVER_MESSAGES: 'https://api.pushover.net/1/messages.json',
} as const;

export const NOTIFICATION_DEDUPLICATION_SEPARATOR = ':';

export const NOTIFICATION_DASHBOARD_PATH = {
	PROJECTS: '/projects',
	ENVIRONMENTS: 'environments',
	DEPLOYMENTS_TAB: 'deployments',
	LOGS_TAB: 'logs',
	SCHEDULES_TAB: 'schedules',
	BACKUPS_TAB: 'backups',
	VOLUME_BACKUPS_TAB: 'volume-backups',
} as const;
