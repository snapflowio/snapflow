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
	SIDEBAR_COLLAPSED_FADE_CLASS,
	SIDEBAR_ITEM_CLASS,
	SIDEBAR_ITEM_ICON_CLASS,
	SIDEBAR_KEEP_OPEN_ATTRIBUTE,
	SIDEBAR_PANE_TITLE_CLASS,
} from '#lib/features/dashboard/lib/sidebar-constants.ts';
import { cn } from '#lib/utils/utils.ts';
import SidebarTooltip from './sidebar-tooltip.svelte';

let { pane }: { pane: SidebarPane } = $props();
</script>

<div class="flex shrink-0 flex-col gap-1 px-2 pt-2">
	<SidebarTooltip label={pane.back.label}>
		{#snippet child({ props })}
			<a
				{...props}
				href={pane.back.href}
				{...{ [SIDEBAR_KEEP_OPEN_ATTRIBUTE]: '' }}
				class={cn(
					SIDEBAR_ITEM_CLASS,
					'text-(--text-subtle) hover-hover:bg-surface-1 hover-hover:text-(--text-primary)'
				)}
			>
				<ArrowLeft aria-hidden="true" class={SIDEBAR_ITEM_ICON_CLASS} />
				<span class={cn('ml-2 min-w-0 truncate', SIDEBAR_COLLAPSED_FADE_CLASS)}
					>{pane.back.label}</span
				>
			</a>
		{/snippet}
	</SidebarTooltip>
	<p class={SIDEBAR_PANE_TITLE_CLASS}>{pane.label}</p>
</div>
