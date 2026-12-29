/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { DISCORD_URL } from '@snapflow/schemas/common/constants/support.constants';

export const DOCS_BASE = '/docs';

export const SITE = {
	NAME: 'Snapflow',
	TITLE: 'Snapflow Docs',
	DESCRIPTION:
		'Deploy apps, databases and sandboxes on machines rented from independent hosts, or rent out your own machine. Guides, SDK reference and host setup.',
	TAGLINE:
		'Run apps, databases and sandboxes on machines from independent hosts.',
	EDIT_URL: 'https://github.com/snapflowio/snapflow/edit/main/apps/docs/',
	DISCORD_URL,
	SOCIAL_IMAGE: {
		PATH: '/docs/assets/snapflow-docs-social.jpg',
		TYPE: 'image/jpeg',
		ALT: 'Purple Snapflow logo above the headline "Snapflow Docs. Guides and SDK reference." on a dark dithered background.',
		WIDTH: 1200,
		HEIGHT: 630,
	},
	THEME_COLOR: '#0a0a0a',
} as const;

export const Path = {
	HOME: '/',
	DOCS: DOCS_BASE,
	DASHBOARD: '/dashboard',
	DASHBOARD_HOST_SIGNUP: '/dashboard/signup?mode=host',
	PRIVACY: '/privacy',
	TERMS: '/terms',
	ABUSE: '/abuse',
	ACCESSIBILITY: '/accessibility',
} as const;

export type Path = (typeof Path)[keyof typeof Path];

export const APP_LINK_REL = 'nofollow';

export function appLinkRel(href: string) {
	return href.startsWith(Path.DASHBOARD) ? APP_LINK_REL : undefined;
}

const landingSection = (section: string, label: string) => ({
	href: `${Path.HOME}#${section}`,
	label,
});

export const SITE_NAV = [
	landingSection('product', 'Product'),
	landingSection('payments', 'Payments'),
	landingSection('security', 'Security'),
	landingSection('hosts', 'Hosts'),
	landingSection('faq', 'FAQ'),
	{ href: Path.DOCS, label: 'Docs' },
] as const;
