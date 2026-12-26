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
import { GlidingIndicator } from '#lib/components/ui/motion/gliding-indicator.svelte.ts';
import { scrollEdges } from '#lib/components/ui/overflow/scroll-fade.ts';
import { AREA_GROUP_LABEL } from '#lib/features/dashboard/lib/navigation-groups.ts';
import { DASHBOARD_ITEM_ICONS } from '#lib/features/dashboard/lib/navigation-item-details.ts';
import {
	SIDEBAR_GROUP_DIVIDER_CLASS,
	SIDEBAR_GROUP_HEADING_CLASS,
	SIDEBAR_GROUP_LABEL_CLASS,
	SIDEBAR_LIST_CLASS,
	SIDEBAR_PANE_CURRENT_SELECTOR,
	SIDEBAR_PANE_MARKER_CLASS,
	SIDEBAR_SUB_MARKER_MOTION_CLASS,
} from '#lib/features/dashboard/lib/sidebar-constants.ts';
import { getDashboardNavigation } from '#lib/features/dashboard/state/dashboard-navigation.svelte.ts';
import { SidebarNavCounts } from '#lib/features/dashboard/state/sidebar-nav-counts.svelte.ts';
import { resolvePath } from '#lib/routing/paths.ts';
import { cn } from '#lib/utils/utils.ts';
import SidebarNavChip from './sidebar-nav-chip.svelte';
import SidebarNavSubs from './sidebar-nav-subs.svelte';
import SidebarPaneNav from './sidebar-pane-nav.svelte';

const navigation = getDashboardNavigation();
const counts = new SidebarNavCounts();
const pane = $derived(navigation.pane);
const activeId = $derived(
	navigation.allPages
		.flatMap((group) => group.items)
		.find((item) => navigation.isActive(item))?.id
);
const marker = new GlidingIndicator(
	() => activeId,
	SIDEBAR_PANE_CURRENT_SELECTOR
);
</script>

<nav
	{@attach scrollEdges}
	aria-label={pane?.label ?? MAIN_LABEL}
	class="scroll-fade scrollbar-none flex min-h-0 flex-1 scroll-py-12 flex-col overflow-y-auto overflow-x-hidden p-2"
>
	{#if pane}
		<SidebarPaneNav groups={pane.groups} />
	{:else}
		<div class="relative flex w-full flex-col gap-3" {@attach marker.attach}>
			{#if marker.visible}
				<span
					aria-hidden="true"
					class={cn(
						SIDEBAR_PANE_MARKER_CLASS,
						marker.animates && SIDEBAR_SUB_MARKER_MOTION_CLASS
					)}
					style:translate={`0 ${marker.y}`}
					style:height={marker.height}
				></span>
			{/if}
			{#each navigation.allPages as group (group.id)}
				<div class="flex w-full flex-col gap-1">
					{#if group.label}
						<div class={SIDEBAR_GROUP_HEADING_CLASS}>
							<span
								aria-hidden="true"
								class={SIDEBAR_GROUP_DIVIDER_CLASS}
							></span>
							<span class={SIDEBAR_GROUP_LABEL_CLASS}>{group.label}</span>
						</div>
					{/if}
					<ul aria-label={group.label ?? undefined} class={SIDEBAR_LIST_CLASS}>
						{#each group.items as item (item.id)}
							{const active = $derived(navigation.isActive(item))}
							<SidebarNavChip
								href={resolvePath(item.path)}
								icon={DASHBOARD_ITEM_ICONS[item.id]}
								label={item.label}
								{active}
								marked
								expanded={active && item.subs !== undefined}
								hint={counts.of(item.id)}
							>
								{#if item.subs}
									<SidebarNavSubs
										subs={item.subs}
										open={active}
										activeSub={active ? navigation.activeSub(item) : undefined}
									/>
								{/if}
							</SidebarNavChip>
						{/each}
					</ul>
				</div>
			{/each}
			{#if navigation.areaParents.length > 0}
				<div class="flex w-full flex-col gap-1">
					<div class={SIDEBAR_GROUP_HEADING_CLASS}>
						<span aria-hidden="true" class={SIDEBAR_GROUP_DIVIDER_CLASS}></span>
						<span class={SIDEBAR_GROUP_LABEL_CLASS}>{AREA_GROUP_LABEL}</span>
					</div>
					<ul aria-label={AREA_GROUP_LABEL} class={SIDEBAR_LIST_CLASS}>
						{#each navigation.areaParents as item (item.id)}
							<SidebarNavChip
								href={resolvePath(item.path)}
								icon={DASHBOARD_ITEM_ICONS[item.id]}
								label={item.label}
								active={false}
								keepOpen
								hint={counts.of(item.id)}
							/>
						{/each}
					</ul>
				</div>
			{/if}
		</div>
	{/if}
</nav>
