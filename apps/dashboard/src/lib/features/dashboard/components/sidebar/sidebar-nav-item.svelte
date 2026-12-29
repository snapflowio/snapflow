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
import type { SidebarPaneItem } from '#lib/components/page/sidebar-pane.svelte.ts';
import {
	SIDEBAR_CURRENT_CLASS,
	SIDEBAR_CURRENT_ICON_CLASS,
	SIDEBAR_ICON_CLASS,
	SIDEBAR_IDLE_CLASS,
	SIDEBAR_KEEP_OPEN_ATTRIBUTE,
	SIDEBAR_LABEL_CLASS,
	SIDEBAR_ROW_CLASS,
	SIDEBAR_SUB_COLLAPSIBLE_CLASS,
	SIDEBAR_SUB_GUIDE_CLASS,
	SIDEBAR_SUB_LIST_CLASS,
	SIDEBAR_SUB_ROW_CLASS,
} from '#lib/features/dashboard/lib/sidebar-constants.ts';
import { getSidebar } from '#lib/features/dashboard/state/sidebar.svelte.ts';
import { cn } from '#lib/utils/utils.ts';
import SidebarHintView from './sidebar-hint.svelte';
import SidebarTooltip from './sidebar-tooltip.svelte';

let { item }: { item: SidebarPaneItem } = $props();

const sidebar = getSidebar();
const Icon = $derived(item.icon);
const subs = $derived(item.subs ?? []);
const current = $derived(
	item.active && (sidebar.collapsed || !subs.some(({ active }) => active))
);
</script>

<li>
	<SidebarTooltip label={item.label}>
		{#snippet child({ props })}
			<a
				{...props}
				href={item.href}
				data-sidebar-current={current ? '' : undefined}
				{...{ [SIDEBAR_KEEP_OPEN_ATTRIBUTE]: item.opensPane ? '' : undefined }}
				aria-current={current ? 'page' : undefined}
				class={cn(
					SIDEBAR_ROW_CLASS,
					item.active ? SIDEBAR_CURRENT_CLASS : SIDEBAR_IDLE_CLASS
				)}
			>
				<Icon
					aria-hidden="true"
					class={item.active ? SIDEBAR_CURRENT_ICON_CLASS : SIDEBAR_ICON_CLASS}
				/>
				<span class={SIDEBAR_LABEL_CLASS}>{item.label}</span>
				{#if item.hint}
					<SidebarHintView hint={item.hint} />
				{/if}
			</a>
		{/snippet}
	</SidebarTooltip>
	{#if subs.length > 0}
		<Collapsible.Root open={item.active}>
			<Collapsible.Content class={SIDEBAR_SUB_COLLAPSIBLE_CLASS}>
				<ul aria-label={item.label} class={SIDEBAR_SUB_LIST_CLASS}>
					<li aria-hidden="true" class={SIDEBAR_SUB_GUIDE_CLASS}></li>
					{#each subs as sub (sub.id)}
						<li>
							<a
								href={sub.href}
								data-sidebar-current={sub.active && !sidebar.collapsed
									? ''
									: undefined}
								aria-current={sub.active ? 'page' : undefined}
								class={cn(
									SIDEBAR_SUB_ROW_CLASS,
									sub.active ? SIDEBAR_CURRENT_CLASS : SIDEBAR_IDLE_CLASS
								)}
							>
								<span class={SIDEBAR_LABEL_CLASS}>{sub.label}</span>
							</a>
						</li>
					{/each}
				</ul>
			</Collapsible.Content>
		</Collapsible.Root>
	{/if}
</li>
