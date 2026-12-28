/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { CANCELLATION_PAGE_PATH } from '@snapflow/schemas/billing/constants/consumer-statements.constants';

export const Path = {
	HOME: '/',
	BLOG: '/blog',
	DASHBOARD: '/dashboard',
	DASHBOARD_LOGIN: '/dashboard/login',
	DASHBOARD_SIGNUP: '/dashboard/signup',
	DASHBOARD_HOST_SIGNUP: '/dashboard/signup?mode=host',
	DOCS: '/docs',
	PRIVACY: '/privacy',
	TERMS: '/terms',
	HOST_TERMS: '/host-terms',
	LEGAL: '/legal',
	ACCESSIBILITY: '/accessibility',
	SANCTIONS: '/legal/sanctions',
	ABUSE: '/abuse',
	CANCEL: CANCELLATION_PAGE_PATH,
} as const;

export const LandingSection = {
	PRODUCT: 'product',
	PAYMENTS: 'payments',
	SECURITY: 'security',
	HOSTS: 'hosts',
	FAQ: 'faq',
} as const;

export const MAIN_CONTENT_ID = 'main-content';

export type Path = (typeof Path)[keyof typeof Path];

export const APP_LINK_REL = 'nofollow';

export function appLinkRel(href: string | null | undefined) {
	return href?.startsWith(Path.DASHBOARD) ? APP_LINK_REL : undefined;
}
