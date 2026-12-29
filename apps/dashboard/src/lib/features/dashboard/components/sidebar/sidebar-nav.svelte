<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const MAIN_LABEL = 'Main';
</script>

<script lang="ts">
import type { Attachment } from 'svelte/attachments';
import type { SidebarPaneGroup } from '#lib/components/page/sidebar-pane.svelte.ts';
import { GlidingIndicator } from '#lib/components/ui/motion/gliding-indicator.svelte.ts';
import { scrollEdges } from '#lib/components/ui/overflow/scroll-fade.ts';
import {
	SIDEBAR_CURRENT_SELECTOR,
	SIDEBAR_GROUP_DIVIDER_CLASS,
	SIDEBAR_GROUP_HEADING_CLASS,
	SIDEBAR_GROUP_LABEL_CLASS,
	SIDEBAR_GROUPS_CLASS,
	SIDEBAR_LIST_CLASS,
	SIDEBAR_MARKER_CLASS,
	SIDEBAR_MARKER_MOTION_CLASS,
} from '#lib/features/dashboard/lib/sidebar-constants.ts';
import { getDashboardNavigation } from '#lib/features/dashboard/state/dashboard-navigation.svelte.ts';
import { getSidebar } from '#lib/features/dashboard/state/sidebar.svelte.ts';
import { SidebarNavCounts } from '#lib/features/dashboard/state/sidebar-nav-counts.svelte.ts';
import { cn } from '#lib/utils/utils.ts';
import SidebarNavItem from './sidebar-nav-item.svelte';

const navigation = getDashboardNavigation();
const sidebar = getSidebar();
const counts = new SidebarNavCounts();
const { pane } = $derived(navigation);
const groups: readonly SidebarPaneGroup[] = $derived(
	pane?.groups ?? navigation.mainGroups(counts.of)
);
const activeItem = $derived(
	groups.flatMap(({ items }) => items).find(({ active }) => active)
);
const activeId = $derived(
	activeItem?.subs?.find(({ active }) => active)?.id ?? activeItem?.id
);
const marker = new GlidingIndicator(
	() => [activeId, sidebar.collapsed],
	SIDEBAR_CURRENT_SELECTOR
);

const revealCurrent: Attachment<HTMLElement> = (list) => {
	if (!activeId) return;
	list
		.querySelector(SIDEBAR_CURRENT_SELECTOR)
		?.scrollIntoView({ block: 'nearest' });
};
</script>

<nav
	{@attach scrollEdges}
	aria-label={pane?.label ?? MAIN_LABEL}
	class="scroll-fade scrollbar-none min-h-0 flex-1 scroll-py-12 overflow-y-auto overflow-x-hidden px-3 py-1"
>
	<div
		class={SIDEBAR_GROUPS_CLASS}
		{@attach marker.attach}
		{@attach revealCurrent}
	>
		{#if marker.visible}
			<span
				aria-hidden="true"
				class={cn(
					SIDEBAR_MARKER_CLASS,
					marker.animates && SIDEBAR_MARKER_MOTION_CLASS
				)}
				style:translate={`0 ${marker.y}`}
				style:height={marker.height}
			></span>
		{/if}
		{#each groups as group (group.id)}
			<div>
				{#if group.label}
					<div class={SIDEBAR_GROUP_HEADING_CLASS}>
						<span aria-hidden="true" class={SIDEBAR_GROUP_DIVIDER_CLASS}></span>
						<span class={SIDEBAR_GROUP_LABEL_CLASS}>{group.label}</span>
					</div>
				{/if}
				<ul aria-label={group.label ?? undefined} class={SIDEBAR_LIST_CLASS}>
					{#each group.items as item (item.id)}
						<SidebarNavItem {item} />
					{/each}
				</ul>
			</div>
		{/each}
	</div>
</nav>
