/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { PUBLIC_SITE_URL } from 'astro:env/client';
import { SUPPORT_EMAIL } from '@snapflow/schemas/common/constants/support.constants';
import {
	SOCIAL_IMAGE_FORMAT,
	SOCIAL_IMAGE_SIZE,
} from '@/components/social/social-image-config';
import { HERO_COPY } from '@/data/landing-copy';

const siteUrl = new URL(PUBLIC_SITE_URL);

export const SITE_CONFIG = {
	NAME: 'Snapflow',
	TITLE:
		'Snapflow: Deploy apps, databases and sandboxes on independent machines',
	DESCRIPTION:
		'Deploy apps, databases, templates and sandboxes on a marketplace of independently operated machines, paid by the second in USDC.',
	LOCALE: 'en_US',
	GITHUB_URL: 'https://github.com/snapflowio',
	URL: siteUrl.origin,
	SUPPORT_EMAIL,
	ABUSE_EMAIL: 'abuse@snapflow.io',
	DISCORD_URL: 'https://discord.gg/v7u3ed4bTC',
	THEME_COLOR: '#0a0a0a',
	BACKGROUND_COLOR: '#0a0a0a',
	COLOR_SCHEME: 'dark',
} as const;

export const SOCIAL_IMAGE = {
	PATH: '/assets/snapflow-social.jpg',
	TYPE: SOCIAL_IMAGE_FORMAT.type,
	ALT: `Purple Snapflow logo above the headline "${HERO_COPY.statement} ${HERO_COPY.qualifier}" on a dark dithered background.`,
	WIDTH: SOCIAL_IMAGE_SIZE.width,
	HEIGHT: SOCIAL_IMAGE_SIZE.height,
} as const;
