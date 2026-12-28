<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { Collapsible } from 'bits-ui';
import { GlidingIndicator } from '#lib/components/ui/motion/gliding-indicator.svelte.ts';
import type { DashboardNavigationItemView } from '#lib/features/dashboard/lib/navigation-groups.ts';
import {
	SIDEBAR_SUB_COLLAPSIBLE_CLASS,
	SIDEBAR_SUB_CURRENT_SELECTOR,
	SIDEBAR_SUB_ITEM_CLASS,
	SIDEBAR_SUB_ITEM_CURRENT_CLASS,
	SIDEBAR_SUB_ITEM_IDLE_CLASS,
	SIDEBAR_SUB_LIST_CLASS,
	SIDEBAR_SUB_MARKER_CLASS,
	SIDEBAR_SUB_MARKER_MOTION_CLASS,
} from '#lib/features/dashboard/lib/sidebar-constants.ts';
import { resolvePath } from '#lib/routing/paths.ts';
import { cn } from '#lib/utils/utils.ts';

interface SidebarNavSubsProps {
	subs: readonly DashboardNavigationItemView[];
	open: boolean;
	activeSub?: DashboardNavigationItemView;
}

let { subs, open, activeSub }: SidebarNavSubsProps = $props();

const marker = new GlidingIndicator(
	() => activeSub?.id,
	SIDEBAR_SUB_CURRENT_SELECTOR
);
</script>

<Collapsible.Root {open}>
	<Collapsible.Content class={SIDEBAR_SUB_COLLAPSIBLE_CLASS}>
		<ul class={SIDEBAR_SUB_LIST_CLASS} {@attach marker.attach}>
			{#if marker.visible}
				<li
					aria-hidden="true"
					class={cn(
						SIDEBAR_SUB_MARKER_CLASS,
						marker.animates && SIDEBAR_SUB_MARKER_MOTION_CLASS
					)}
					style:translate={`0 ${marker.y}`}
					style:height={marker.height}
				></li>
			{/if}
			{#each subs as sub (sub.id)}
				{const current = $derived(sub.id === activeSub?.id)}
				<li>
					<a
						href={resolvePath(sub.path)}
						aria-current={current ? 'page' : undefined}
						data-sub-current={current ? '' : undefined}
						class={cn(
							SIDEBAR_SUB_ITEM_CLASS,
							current
								? SIDEBAR_SUB_ITEM_CURRENT_CLASS
								: SIDEBAR_SUB_ITEM_IDLE_CLASS
						)}
					>
						{sub.label}
					</a>
				</li>
			{/each}
		</ul>
	</Collapsible.Content>
</Collapsible.Root>
