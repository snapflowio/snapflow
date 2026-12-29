<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import ArrowLeft from '@lucide/svelte/icons/arrow-left';
import type { SidebarPane } from '#lib/components/page/sidebar-pane.svelte.ts';
import {
	SIDEBAR_ICON_CLASS,
	SIDEBAR_IDLE_CLASS,
	SIDEBAR_KEEP_OPEN_ATTRIBUTE,
	SIDEBAR_LABEL_CLASS,
	SIDEBAR_ROW_CLASS,
} from '#lib/features/dashboard/lib/sidebar-constants.ts';
import { cn } from '#lib/utils/utils.ts';
import SidebarTooltip from './sidebar-tooltip.svelte';

let { pane }: { pane: SidebarPane } = $props();
</script>

<div class="flex shrink-0 flex-col gap-0.5 px-3 pt-1 pb-2">
	<SidebarTooltip label={pane.back.label}>
		{#snippet child({ props })}
			<a
				{...props}
				href={pane.back.href}
				{...{ [SIDEBAR_KEEP_OPEN_ATTRIBUTE]: '' }}
				class={cn(SIDEBAR_ROW_CLASS, SIDEBAR_IDLE_CLASS)}
			>
				<ArrowLeft aria-hidden="true" class={SIDEBAR_ICON_CLASS} />
				<span class={SIDEBAR_LABEL_CLASS}>{pane.back.label}</span>
			</a>
		{/snippet}
	</SidebarTooltip>
	<p
		class="truncate px-(--sidebar-inset) font-semibold text-(--text-primary) text-sm leading-(--sidebar-row) in-data-[collapsible=icon]:hidden"
	>
		{pane.label}
	</p>
</div>
