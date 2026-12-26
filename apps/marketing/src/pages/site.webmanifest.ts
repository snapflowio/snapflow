/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { APIRoute } from 'astro';
import { SITE_CONFIG } from '@/config/site';
import { Path } from '@/constants/paths';

const ICONS = [
	{ src: '/assets/icon-192.png', sizes: '192x192', type: 'image/png' },
	{ src: '/assets/icon-512.png', sizes: '512x512', type: 'image/png' },
	{
		src: '/assets/icon-maskable-512.png',
		sizes: '512x512',
		type: 'image/png',
		purpose: 'maskable',
	},
];

export const GET: APIRoute = () =>
	new Response(
		JSON.stringify({
			name: SITE_CONFIG.NAME,
			short_name: SITE_CONFIG.NAME,
			description: SITE_CONFIG.DESCRIPTION,
			start_url: Path.HOME,
			scope: Path.HOME,
			display: 'browser',
			theme_color: SITE_CONFIG.THEME_COLOR,
			background_color: SITE_CONFIG.BACKGROUND_COLOR,
			icons: ICONS,
		}),
		{ headers: { 'Content-Type': 'application/manifest+json' } }
	);
