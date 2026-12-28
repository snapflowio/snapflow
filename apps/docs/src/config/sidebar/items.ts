/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { StarlightUserConfig } from '@astrojs/starlight/types';

export type Sidebar = NonNullable<StarlightUserConfig['sidebar']>;
export type SidebarItem = Sidebar[number];

const SUBSECTIONS_START_COLLAPSED = false;

export function sidebarGroup(
	label: string,
	items: readonly SidebarItem[]
): SidebarItem {
	return { label, items: [...items] };
}

export function sidebarSubsection(
	label: string,
	items: readonly SidebarItem[]
): SidebarItem {
	return { label, items: [...items], collapsed: SUBSECTIONS_START_COLLAPSED };
}

export function sidebarPage(slug: string, label: string): SidebarItem {
	return { slug, label };
}
