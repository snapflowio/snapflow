<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { Attachment } from 'svelte/attachments';
import type { SidebarPaneGroup } from '#lib/components/page/sidebar-pane.svelte.ts';
import { GlidingIndicator } from '#lib/components/ui/motion/gliding-indicator.svelte.ts';
import {
	SIDEBAR_GROUP_DIVIDER_CLASS,
	SIDEBAR_GROUP_HEADING_CLASS,
	SIDEBAR_GROUP_LABEL_CLASS,
	SIDEBAR_LIST_CLASS,
	SIDEBAR_PANE_CURRENT_SELECTOR,
	SIDEBAR_PANE_MARKER_CLASS,
	SIDEBAR_SUB_MARKER_MOTION_CLASS,
} from '#lib/features/dashboard/lib/sidebar-constants.ts';
import { cn } from '#lib/utils/utils.ts';
import SidebarNavChip from './sidebar-nav-chip.svelte';

let { groups }: { groups: readonly SidebarPaneGroup[] } = $props();

const activeId = $derived(
	groups.flatMap(({ items }) => items).find(({ active }) => active)?.id
);
const marker = new GlidingIndicator(
	() => activeId,
	SIDEBAR_PANE_CURRENT_SELECTOR
);

const revealCurrent: Attachment<HTMLElement> = (list) => {
	if (!activeId) return;
	list
		.querySelector(SIDEBAR_PANE_CURRENT_SELECTOR)
		?.scrollIntoView({ block: 'nearest' });
};
</script>

<div
	class="relative flex w-full flex-col gap-3"
	{@attach marker.attach}
	{@attach revealCurrent}
>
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
	{#each groups as group (group.id)}
		<div class="flex w-full flex-col gap-1">
			{#if group.label}
				<div class={SIDEBAR_GROUP_HEADING_CLASS}>
					<span aria-hidden="true" class={SIDEBAR_GROUP_DIVIDER_CLASS}></span>
					<span class={SIDEBAR_GROUP_LABEL_CLASS}>{group.label}</span>
				</div>
			{/if}
			<ul aria-label={group.label ?? undefined} class={SIDEBAR_LIST_CLASS}>
				{#each group.items as item (item.id)}
					<SidebarNavChip
						href={item.href}
						icon={item.icon}
						label={item.label}
						active={item.active}
						hint={item.hint}
						marked
					/>
				{/each}
			</ul>
		</div>
	{/each}
</div>
