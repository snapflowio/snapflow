/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

const TEMPLATE_ID_PARAMETER = ':templateId';

const LOGO_SEGMENT = 'logo';

export const TEMPLATE_ROUTE = {
	ROOT: 'templates',
	TAGS: 'tags',
	TEMPLATE: TEMPLATE_ID_PARAMETER,
	LOGO_SEGMENT,
	LOGO: `${TEMPLATE_ID_PARAMETER}/${LOGO_SEGMENT}`,
	BOOKMARK: `${TEMPLATE_ID_PARAMETER}/bookmark`,
	DEPLOY: `${TEMPLATE_ID_PARAMETER}/deploy`,
} as const;

export const TEMPLATE_LOGO = {
	CONTENT_TYPES: {
		'.gif': 'image/gif',
		'.ico': 'image/x-icon',
		'.jpeg': 'image/jpeg',
		'.jpg': 'image/jpeg',
		'.png': 'image/png',
		'.svg': 'image/svg+xml',
		'.webp': 'image/webp',
	} as Readonly<Record<string, string>>,
	FALLBACK_CONTENT_TYPE: 'application/octet-stream',
	VERSION_QUERY: 'v',
	VARIANT_QUERY: 'variant',
	VERSION_LENGTH: 16,
	HEADERS: {
		'Cache-Control': 'public, max-age=31536000, immutable',
		'Content-Security-Policy':
			"default-src 'none'; style-src 'unsafe-inline'; sandbox",
		'X-Content-Type-Options': 'nosniff',
	} as Readonly<Record<string, string>>,
} as const;

export const TEMPLATE_DEPLOY = {
	FILE_MOUNT_ROOT: '/',
	JWT_SECRET_ENV_PREFIX: 'TEMPLATE_JWT_SECRET_',
	ENV_LINE_SEPARATOR: '\n',
	NAME_SUFFIX_SEPARATOR: '-',
	FIRST_NAME_SUFFIX: 2,
	MESSAGE_SEPARATOR: ' ',
} as const;
