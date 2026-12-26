/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import rss from '@astrojs/rss';
import type { APIRoute } from 'astro';
import { CHANGELOG } from '../../config/changelog';
import { publishedChangelog } from '../../lib/changelog/changelog-entries';

export const GET: APIRoute = async ({ site }) => {
	if (!site) {
		throw new Error('The changelog feed needs PUBLIC_SITE_URL to be set');
	}
	const entries = await publishedChangelog();
	return rss({
		title: CHANGELOG.TITLE,
		description: CHANGELOG.DESCRIPTION,
		site: new URL(CHANGELOG.PAGE_PATH, site),
		trailingSlash: false,
		items: entries.slice(0, CHANGELOG.FEED_LIMIT).map((entry) => ({
			title: entry.data.title,
			pubDate: entry.data.date,
			link: `${CHANGELOG.PAGE_PATH}#${entry.id}`,
			content: entry.rendered?.html,
			categories: [...entry.data.areas],
		})),
	});
};
