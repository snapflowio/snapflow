/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import * as z from 'zod';
import type { SidebarPaneGroup } from '#lib/components/page/sidebar-pane.svelte.ts';
import {
	type ResourceNavigationGroup,
	type ResourcePageMeta,
	resourcePaneGroups,
} from '#lib/components/resource/resource-navigation.ts';
import Gauge from '~icons/keyline-icons/gauge-two-tone';
import LayoutDashboard from '~icons/keyline-icons/layout-dashboard-two-tone';
import ShieldCheck from '~icons/keyline-icons/shield-check-two-tone';
import SlidersHorizontal from '~icons/keyline-icons/sliders-horizontal-two-tone';

export const OrganizationPage = {
	Overview: 'overview',
	Quotas: 'quotas',
	Limits: 'limits',
	SupportAccess: 'support-access',
} as const;

export type OrganizationPage =
	(typeof OrganizationPage)[keyof typeof OrganizationPage];

export const organizationDetailSearchSchema = z.object({
	tab: z.enum(OrganizationPage).catch(OrganizationPage.Overview),
});

export const ORGANIZATION_PAGE_META: Readonly<
	Record<OrganizationPage, ResourcePageMeta>
> = {
	[OrganizationPage.Overview]: {
		label: 'Overview',
		description: 'Balance, members, quotas and details of the organization.',
		icon: LayoutDashboard,
	},
	[OrganizationPage.Quotas]: {
		label: 'Quotas',
		description: 'What the organization can run on marketplace machines.',
		icon: Gauge,
	},
	[OrganizationPage.Limits]: {
		label: 'Limits',
		description: 'Sandbox, storage and request limits.',
		icon: SlidersHorizontal,
	},
	[OrganizationPage.SupportAccess]: {
		label: 'Support access',
		description:
			'Access the owners granted, and emergency access two admins approve.',
		icon: ShieldCheck,
	},
};

const ORGANIZATION_NAVIGATION: readonly ResourceNavigationGroup<OrganizationPage>[] =
	[
		{
			id: 'organization',
			label: null,
			pages: Object.values(OrganizationPage),
		},
	];

export function organizationPaneGroups(
	pathname: string,
	active: OrganizationPage
): SidebarPaneGroup[] {
	return resourcePaneGroups({
		navigation: ORGANIZATION_NAVIGATION,
		meta: ORGANIZATION_PAGE_META,
		isActive: (page) => page === active,
		href: (page) =>
			page === OrganizationPage.Overview ? pathname : `${pathname}?tab=${page}`,
	});
}
