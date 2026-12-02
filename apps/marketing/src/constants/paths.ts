/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const Path = {
	HOME: '/',
	HOSTS: '/#hosts',
	BLOG: '/blog',
	DASHBOARD: '/dashboard',
	DASHBOARD_LOGIN: '/dashboard/login',
	DASHBOARD_SIGNUP: '/dashboard/signup',
	DASHBOARD_HOST_SIGNUP: '/dashboard/signup?mode=host',
	DOCS: '/docs',
	PRIVACY: '/privacy',
	TERMS: '/terms',
	ABUSE: '/abuse',
	CONCEPTS: '/concepts',
	CONCEPT_STORY: '/concepts/story',
	CONCEPT_EDITORIAL: '/concepts/editorial',
	CONCEPT_INSTRUMENT: '/concepts/instrument',
	ALT: '/alt',
	ALT_CONSOLE: '/alt/console',
	ALT_GRID: '/alt/grid',
	ALT_LAUNCH: '/alt/launch',
} as const;

export type Path = (typeof Path)[keyof typeof Path];
