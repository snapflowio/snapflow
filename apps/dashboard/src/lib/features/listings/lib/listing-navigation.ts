/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { SidebarPaneGroup } from '#lib/components/page/sidebar-pane.svelte.ts';
import {
	type ResourceNavigationGroup,
	type ResourcePageMeta,
	resourcePaneGroups,
} from '#lib/components/resource/resource-navigation.ts';
import { resolve } from '$app/paths';
import Gauge from '~icons/keyline-icons/gauge-two-tone';
import LayoutDashboard from '~icons/keyline-icons/layout-dashboard-two-tone';
import ShieldCheck from '~icons/keyline-icons/shield-check-two-tone';

const LISTING_ROUTE = '/(app)/(dashboard)/listings/[machineId]';

export const ListingPage = {
	Overview: 'overview',
	Benchmarks: 'benchmarks',
	Reliability: 'reliability',
} as const;

export type ListingPage = (typeof ListingPage)[keyof typeof ListingPage];

const LISTING_ROUTES = {
	[ListingPage.Overview]: LISTING_ROUTE,
	[ListingPage.Benchmarks]: `${LISTING_ROUTE}/benchmarks`,
	[ListingPage.Reliability]: `${LISTING_ROUTE}/reliability`,
} as const satisfies Record<ListingPage, string>;

export const LISTING_PAGE_META: Readonly<
	Record<ListingPage, ResourcePageMeta>
> = {
	[ListingPage.Overview]: {
		label: 'Overview',
		description: 'Specs, pricing and the host of this machine.',
		icon: LayoutDashboard,
	},
	[ListingPage.Benchmarks]: {
		label: 'Benchmarks',
		description: 'Measured speed of the CPU, memory, disk and network.',
		icon: Gauge,
	},
	[ListingPage.Reliability]: {
		label: 'Reliability',
		description: 'Track record and current standing of the machine.',
		icon: ShieldCheck,
	},
};

const LISTING_NAVIGATION: readonly ResourceNavigationGroup<ListingPage>[] = [
	{ id: 'listing', label: null, pages: Object.values(ListingPage) },
];

interface ListingPaneOptions {
	machineId: string;
	routeId: string | null;
	search: string;
}

export function listingPaneGroups({
	machineId,
	routeId,
	search,
}: ListingPaneOptions): SidebarPaneGroup[] {
	return resourcePaneGroups({
		navigation: LISTING_NAVIGATION,
		meta: LISTING_PAGE_META,
		isActive: (page) => LISTING_ROUTES[page] === routeId,
		href: (page) => `${resolve(LISTING_ROUTES[page], { machineId })}${search}`,
	});
}
