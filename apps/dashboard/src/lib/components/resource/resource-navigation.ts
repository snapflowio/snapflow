/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { IconComponent } from '#lib/components/icons/icon-component.ts';
import type {
	SidebarHint,
	SidebarPaneGroup,
} from '#lib/components/page/sidebar-pane.svelte.ts';

export interface ResourcePageMeta {
	label: string;
	description: string;
	icon: IconComponent;
}

export interface ResourceNavigationGroup<Page extends string> {
	id: string;
	label: string | null;
	pages: readonly Page[];
}

interface ResourcePaneOptions<Page extends string> {
	navigation: readonly ResourceNavigationGroup<Page>[];
	meta: Readonly<Record<Page, ResourcePageMeta>>;
	isActive: (page: Page) => boolean;
	href: (page: Page) => string;
	canOpen?: (page: Page) => boolean;
	hint?: (page: Page) => SidebarHint | undefined;
}

export function resourcePaneGroups<Page extends string>({
	navigation,
	meta,
	isActive,
	href,
	canOpen = () => true,
	hint,
}: ResourcePaneOptions<Page>): SidebarPaneGroup[] {
	return navigation
		.map(({ id, label, pages }) => ({
			id,
			label,
			items: pages.filter(canOpen).map((page) => ({
				id: page,
				label: meta[page].label,
				icon: meta[page].icon,
				href: href(page),
				active: isActive(page),
				hint: hint?.(page),
			})),
		}))
		.filter(({ items }) => items.length > 0);
}
