/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type {
	SidebarHint,
	SidebarPaneGroup,
} from '#lib/components/page/sidebar-pane.svelte.ts';
import {
	type ResourceNavigationGroup,
	type ResourcePageMeta,
	resourcePaneGroups,
} from '#lib/components/resource/resource-navigation.ts';
import HeartPulse from '~icons/keyline-icons/heart-pulse-two-tone';
import LayoutDashboard from '~icons/keyline-icons/layout-dashboard-two-tone';
import MessageSquareAlert from '~icons/keyline-icons/message-square-alert-two-tone';
import Package from '~icons/keyline-icons/package-two-tone';
import SettingsIcon from '~icons/keyline-icons/settings-two-tone';
import ShieldCheck from '~icons/keyline-icons/shield-check-two-tone';
import Store from '~icons/keyline-icons/store-two-tone';
import {
	MachinePage,
	machinePageHref,
	machinePageRoute,
} from './machine-routes.ts';

export const MACHINE_PAGE_META: Readonly<
	Record<MachinePage, ResourcePageMeta>
> = {
	[MachinePage.Overview]: {
		label: 'Overview',
		description: 'Capacity, workloads and details of the machine.',
		icon: LayoutDashboard,
	},
	[MachinePage.Health]: {
		label: 'Health',
		description: 'Local benchmark results and diagnostic checks.',
		icon: HeartPulse,
	},
	[MachinePage.Software]: {
		label: 'Software',
		description: 'The Snapflow version and the services it runs.',
		icon: Package,
	},
	[MachinePage.Listing]: {
		label: 'Listing',
		description: 'Who can run on the machine, your rates and what it earns.',
		icon: Store,
	},
	[MachinePage.Trust]: {
		label: 'Trust',
		description: 'Reliability scores and the qualification of the machine.',
		icon: ShieldCheck,
	},
	[MachinePage.Complaints]: {
		label: 'Complaints',
		description: 'Abuse reports your ISP sent about this machine.',
		icon: MessageSquareAlert,
	},
	[MachinePage.Settings]: {
		label: 'Settings',
		description: 'Maintenance window, offered capacity and payouts.',
		icon: SettingsIcon,
	},
};

const MACHINE_NAVIGATION: readonly ResourceNavigationGroup<MachinePage>[] = [
	{
		id: 'machine',
		label: null,
		pages: [MachinePage.Overview, MachinePage.Health, MachinePage.Software],
	},
	{
		id: 'marketplace',
		label: 'Marketplace',
		pages: [MachinePage.Listing, MachinePage.Trust, MachinePage.Complaints],
	},
	{
		id: 'configuration',
		label: 'Configuration',
		pages: [MachinePage.Settings],
	},
];

interface MachinePaneOptions {
	machineId: string;
	routeId: string | null;
	canOpen: (page: MachinePage) => boolean;
	hint: (page: MachinePage) => SidebarHint | undefined;
}

export function machinePaneGroups({
	machineId,
	routeId,
	...options
}: MachinePaneOptions): SidebarPaneGroup[] {
	return resourcePaneGroups({
		...options,
		navigation: MACHINE_NAVIGATION,
		meta: MACHINE_PAGE_META,
		isActive: (page) => machinePageRoute(page) === routeId,
		href: (page) => machinePageHref(machineId, page),
	});
}
