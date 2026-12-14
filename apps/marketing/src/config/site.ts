/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { PUBLIC_SITE_URL } from 'astro:env/client';

const siteUrl = new URL(PUBLIC_SITE_URL);

export const SITE_CONFIG = {
	NAME: 'Snapflow',
	TITLE: 'Snapflow: Deploy apps on independent CPU and GPU machines',
	DESCRIPTION:
		'Run apps, jobs, and sandboxes on independently operated CPU and GPU machines. Compare prices and pick where they run.',
	LOCALE: 'en_US',
	GITHUB_URL: 'https://github.com/snapflowio',
	URL: siteUrl.origin,
	DOMAIN: siteUrl.hostname,
	SUPPORT_EMAIL: 'support@snapflow.io',
	SALES_EMAIL: 'sales@snapflow.io',
	ABUSE_EMAIL: 'abuse@snapflow.io',
	DISCORD_URL: 'https://discord.gg/v7u3ed4bTC',
	THEME_COLOR: '#0a0a0a',
	BACKGROUND_COLOR: '#0a0a0a',
	COLOR_SCHEME: 'dark',
} as const;

export const SOCIAL_IMAGE = {
	PATH: '/assets/snapflow-social.jpg',
	TYPE: 'image/jpeg',
	ALT: 'Purple Snapflow logo above the headline "Deploy apps. Powered by many." on a dark dithered background.',
	WIDTH: 1200,
	HEIGHT: 630,
} as const;
