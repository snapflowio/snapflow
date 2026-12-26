<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Snippet } from 'svelte';
import type { IconComponent } from '#lib/components/icons/icon-component.ts';
import type { SidebarHint } from '#lib/components/page/sidebar-pane.svelte.ts';

interface SidebarNavChipProps {
	href: string;
	icon: IconComponent;
	label: string;
	active: boolean;
	expanded?: boolean;
	marked?: boolean;
	keepOpen?: boolean;
	hint?: SidebarHint;
	children?: Snippet;
}
</script>

<script lang="ts">
import {
	SIDEBAR_ITEM_ACTIVE_CLASS,
	SIDEBAR_ITEM_CLASS,
	SIDEBAR_ITEM_ICON_CLASS,
	SIDEBAR_ITEM_IDLE_CLASS,
	SIDEBAR_ITEM_LABEL_CLASS,
	SIDEBAR_ITEM_MARKED_CLASS,
	SIDEBAR_KEEP_OPEN_ATTRIBUTE,
	SIDEBAR_NAV_ITEM_HEIGHT_CLASS,
} from '#lib/features/dashboard/lib/sidebar-constants.ts';
import { getSidebar } from '#lib/features/dashboard/state/sidebar.svelte.ts';
import { cn } from '#lib/utils/utils.ts';
import SidebarHintView from './sidebar-hint.svelte';
import SidebarTooltip from './sidebar-tooltip.svelte';

let {
	href,
	icon: Icon,
	label,
	active,
	expanded = false,
	marked = false,
	keepOpen = false,
	hint,
	children,
}: SidebarNavChipProps = $props();

const sidebar = getSidebar();
const stateClass = $derived.by(() => {
	if (!active) return SIDEBAR_ITEM_IDLE_CLASS;
	return marked ? SIDEBAR_ITEM_MARKED_CLASS : SIDEBAR_ITEM_ACTIVE_CLASS;
});
</script>

<li>
	<SidebarTooltip {label}>
		{#snippet child({ props })}
			<a
				{...props}
				{href}
				data-pane-current={marked && active ? '' : undefined}
				{...{ [SIDEBAR_KEEP_OPEN_ATTRIBUTE]: keepOpen ? '' : undefined }}
				aria-current={active && (!expanded || sidebar.collapsed)
					? 'page'
					: undefined}
				class={cn(
					SIDEBAR_ITEM_CLASS,
					marked && 'relative',
					SIDEBAR_NAV_ITEM_HEIGHT_CLASS,
					stateClass
				)}
			>
				<Icon aria-hidden="true" class={SIDEBAR_ITEM_ICON_CLASS} />
				<span class={SIDEBAR_ITEM_LABEL_CLASS}>{label}</span>
				{#if hint}
					<SidebarHintView {hint} />
				{/if}
			</a>
		{/snippet}
	</SidebarTooltip>
	{@render children?.()}
</li>
