/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createContext } from 'svelte';
import {
	type SidebarHint,
	type SidebarPane,
	type SidebarPaneGroup,
	type SidebarPaneItem,
	sidebarPane,
} from '#lib/components/page/sidebar-pane.svelte.ts';
import { getAuth } from '#lib/features/auth/state/auth.svelte.ts';
import {
	AREA_GROUP_LABEL,
	AREA_PARENTS,
	adminNavigationGroups,
	billingNavigationGroups,
	type DashboardNavigationGroupView,
	type DashboardNavigationItemView,
	HOME_ITEM,
	mainNavigationGroups,
	settingsNavigationGroups,
} from '#lib/features/dashboard/lib/navigation-groups.ts';
import {
	DASHBOARD_ITEM_ICONS,
	NAVIGATION_READ_PERMISSIONS,
} from '#lib/features/dashboard/lib/navigation-item-details.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';
import { isRoutePathActive } from '#lib/routing/router-path.ts';
import { page } from '$app/state';

const SidebarArea = {
	Billing: 'billing',
	Settings: 'settings',
	Admin: 'admin',
} as const;

type SidebarArea = (typeof SidebarArea)[keyof typeof SidebarArea];

function withSubs(
	group: DashboardNavigationGroupView
): readonly DashboardNavigationItemView[] {
	return group.items.flatMap((item) => [item, ...(item.subs ?? [])]);
}

const EXACT_ACTIVE_PATHS: ReadonlySet<string> = new Set([
	Path.HOME,
	Path.SETTINGS,
	Path.ACCOUNT,
]);

export interface DashboardNavigationAreaView {
	id: SidebarArea;
	label: string;
	groups: readonly DashboardNavigationGroupView[];
}

interface NavigationMatch {
	path: Path;
	owner: Path;
}

const AREA_GROUP_ID = 'areas';
const NO_NAVIGATION_GROUPS: readonly DashboardNavigationGroupView[] = [];

function isExactPath(path: Path): boolean {
	return EXACT_ACTIVE_PATHS.has(path);
}

function isHomePath(path: Path): boolean {
	return path === Path.HOME;
}

function longestMatch<T extends { path: Path }>(
	pathname: string,
	entries: readonly T[],
	exact: (path: Path) => boolean = isHomePath
): T | undefined {
	return entries
		.filter((entry) =>
			isRoutePathActive(pathname, resolvePath(entry.path), exact(entry.path))
		)
		.toSorted((left, right) => right.path.length - left.path.length)[0];
}

function areaItems(
	area: DashboardNavigationAreaView
): readonly { path: Path; area: DashboardNavigationAreaView }[] {
	return area.groups.flatMap((group) =>
		group.items.map((item) => ({ path: item.path, area }))
	);
}

export class DashboardNavigation {
	readonly #auth = getAuth();
	readonly permission = getOrganizationPermission();

	#permittedItems = (
		items: readonly DashboardNavigationItemView[]
	): readonly DashboardNavigationItemView[] =>
		items
			.filter(({ id }) => {
				const permission = NAVIGATION_READ_PERMISSIONS[id];
				return !permission || this.permission.can(permission);
			})
			.map((item) => {
				if (!item.subs) return item;
				const subs = this.#permittedItems(item.subs);
				return { ...item, path: subs[0]?.path ?? item.path, subs };
			});

	#permitted = (
		groups: readonly DashboardNavigationGroupView[]
	): readonly DashboardNavigationGroupView[] =>
		groups
			.map((group) => ({ ...group, items: this.#permittedItems(group.items) }))
			.filter((group) => group.items.length > 0);

	readonly allPages: readonly DashboardNavigationGroupView[] = $derived(
		this.#permitted(mainNavigationGroups)
	);

	readonly billing: readonly DashboardNavigationGroupView[] = $derived(
		this.#permitted(billingNavigationGroups)
	);

	readonly settings: readonly DashboardNavigationGroupView[] = $derived(
		this.#permitted(settingsNavigationGroups)
	);

	readonly admin: readonly DashboardNavigationGroupView[] = $derived(
		this.#auth.isAdmin ? adminNavigationGroups : NO_NAVIGATION_GROUPS
	);

	readonly areas: readonly DashboardNavigationAreaView[] = $derived(
		[
			{
				id: SidebarArea.Billing,
				label: AREA_PARENTS.billing.label,
				groups: this.billing,
			},
			{
				id: SidebarArea.Settings,
				label: AREA_PARENTS.settings.label,
				groups: this.settings,
			},
			{
				id: SidebarArea.Admin,
				label: AREA_PARENTS.admin.label,
				groups: this.admin,
			},
		].filter((area) => area.groups.length > 0)
	);

	readonly areaParents: readonly DashboardNavigationItemView[] = $derived(
		this.areas.flatMap((area) => {
			const first = area.groups[0]?.items[0];
			if (!first) return [];
			return [{ ...AREA_PARENTS[area.id], path: first.path }];
		})
	);

	readonly #topMatches: readonly NavigationMatch[] = $derived(
		this.allPages
			.flatMap((group) => group.items)
			.flatMap((item) => [
				{ path: item.path, owner: item.path },
				...(item.subs ?? []).map((sub) => ({
					path: sub.path,
					owner: item.path,
				})),
			])
	);

	readonly area: DashboardNavigationAreaView | null = $derived(
		longestMatch(page.url.pathname, this.areas.flatMap(areaItems))?.area ?? null
	);

	readonly pane: SidebarPane | null = $derived(
		sidebarPane.current ?? this.#areaPane
	);

	readonly #activePath: Path | undefined = $derived(
		this.area
			? longestMatch(
					page.url.pathname,
					this.area.groups.flatMap((group) => group.items),
					isExactPath
				)?.path
			: longestMatch(page.url.pathname, this.#topMatches)?.owner
	);

	get #areaPane(): SidebarPane | null {
		const { area } = this;
		if (!area) return null;
		return {
			label: area.label,
			back: { label: HOME_ITEM.label, href: resolvePath(HOME_ITEM.path) },
			groups: area.groups.map(({ id, label, items }) => ({
				id,
				label,
				items: items.map(this.#paneItem),
			})),
		};
	}

	#paneItem = (item: DashboardNavigationItemView): SidebarPaneItem => {
		const active = this.isActive(item);
		const activeSub = active ? this.activeSub(item) : undefined;
		return {
			id: item.id,
			label: item.label,
			icon: DASHBOARD_ITEM_ICONS[item.id],
			href: resolvePath(item.path),
			active,
			subs: item.subs?.map((sub) => ({
				id: sub.id,
				label: sub.label,
				href: resolvePath(sub.path),
				active: sub.id === activeSub?.id,
			})),
		};
	};

	mainGroups = (
		hintOf: (id: DashboardNavigationItemView['id']) => SidebarHint | undefined
	): readonly SidebarPaneGroup[] => {
		const pages = this.allPages.map(({ id, label, items }) => ({
			id,
			label,
			items: items.map((item) => ({
				...this.#paneItem(item),
				hint: hintOf(item.id),
			})),
		}));
		if (this.areaParents.length === 0) return pages;
		return [
			...pages,
			{
				id: AREA_GROUP_ID,
				label: AREA_GROUP_LABEL,
				items: this.areaParents.map((item) => ({
					...this.#paneItem(item),
					hint: hintOf(item.id),
					active: false,
					opensPane: true,
				})),
			},
		];
	};

	isActive = (item: DashboardNavigationItemView): boolean =>
		item.path === this.#activePath;

	activeSub = (
		item: DashboardNavigationItemView
	): DashboardNavigationItemView | undefined =>
		item.subs ? longestMatch(page.url.pathname, item.subs) : undefined;

	pageAt = (pathname: string): DashboardNavigationItemView | undefined =>
		longestMatch(
			pathname,
			[
				...this.allPages,
				...this.billing,
				...this.settings,
				...this.admin,
			].flatMap(withSubs),
			isExactPath
		);
}

export const [getDashboardNavigation, setDashboardNavigation] =
	createContext<DashboardNavigation>();
