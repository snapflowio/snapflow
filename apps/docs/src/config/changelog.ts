/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { DOCS_BASE } from './site';

export const CHANGELOG_AREAS = [
	'apps',
	'sandboxes',
	'billing',
	'hosts',
	'sdk',
	'api',
] as const;

export type ChangelogArea = (typeof CHANGELOG_AREAS)[number];

export const CHANGELOG_AREA_LABELS = {
	apps: 'Apps',
	sandboxes: 'Sandboxes',
	billing: 'Billing',
	hosts: 'Hosts',
	sdk: 'SDK',
	api: 'API',
} as const satisfies Record<ChangelogArea, string>;

export const CHANGELOG = {
	TITLE: 'Snapflow changelog',
	DESCRIPTION:
		'Changes to Snapflow apps, sandboxes, billing, hosts and the SDK.',
	PAGE_PATH: `${DOCS_BASE}/changelog/`,
	FEED_PATH: `${DOCS_BASE}/changelog/rss.xml`,
	FEED_LIMIT: 50,
	EMPTY_MESSAGE: 'No entries yet.',
	BREAKING_LABEL: 'Breaking change',
	DETAIL_SEPARATOR: ' · ',
	LOCALE: 'en-US',
	TIME_ZONE: 'UTC',
} as const;
