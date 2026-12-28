/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const GITHUB_WEB_HOST = 'github.com';
export const GITHUB_API_URL = 'https://api.github.com';
export const GITHUB_DATA_RESIDENCY_SUFFIX = '.ghe.com';
export const GITHUB_ENTERPRISE_API_PATH = '/api/v3';

export const GITHUB_APP = {
	NAME_PREFIX: 'Snapflow',
	NAME_SUFFIX_BYTES: 3,
	PERMISSIONS: {
		contents: 'read',
		metadata: 'read',
		pull_requests: 'write',
	},
	EVENTS: ['push', 'pull_request'],
} as const;

export const GITHUB_SETUP_ACTION = {
	REQUEST: 'request',
	UPDATE: 'update',
} as const;

export const GITHUB_WRITE_PERMISSIONS: ReadonlySet<string> = new Set([
	'admin',
	'write',
]);

export const GITHUB_NO_PERMISSION = 'none';

export const GITHUB_BOT_USER_TYPE = 'Bot';

export const GITHUB_COMMENTS_PER_PAGE = 100;

export const GITHUB_PULL_REQUEST_FILES = {
	PER_PAGE: 100,
	LISTED_MAXIMUM: 3_000,
} as const;

export const GITHUB_TOKEN_USERNAME = 'x-access-token';

export const GITHUB_WEBHOOK_AUDIT_ACTOR_ID = 'github-webhook';
