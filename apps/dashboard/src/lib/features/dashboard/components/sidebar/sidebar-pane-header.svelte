<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { SidebarPane } from '#lib/components/page/sidebar-pane.svelte.ts';
import {
	SIDEBAR_ICON_CLASS,
	SIDEBAR_IDLE_CLASS,
	SIDEBAR_KEEP_OPEN_ATTRIBUTE,
	SIDEBAR_LABEL_CLASS,
	SIDEBAR_ROW_CLASS,
} from '#lib/features/dashboard/lib/sidebar-constants.ts';
import { cn } from '#lib/utils/utils.ts';
import ArrowLeft from '~icons/keyline-icons/arrow-left-two-tone';
import SidebarTooltip from './sidebar-tooltip.svelte';

let { pane }: { pane: SidebarPane } = $props();
</script>

<div class="shrink-0 px-3 pb-2">
	<SidebarTooltip label={`Back to ${pane.back.label}`}>
		{#snippet child({ props })}
			<a
				{...props}
				href={pane.back.href}
				{...{ [SIDEBAR_KEEP_OPEN_ATTRIBUTE]: '' }}
				class={cn(SIDEBAR_ROW_CLASS, SIDEBAR_IDLE_CLASS)}
			>
				<ArrowLeft aria-hidden="true" class={SIDEBAR_ICON_CLASS} />
				<span class={cn(SIDEBAR_LABEL_CLASS, 'text-(--text-primary)')}
					>{pane.label}</span
				>
				<span class="sr-only">, back to {pane.back.label}</span>
			</a>
		{/snippet}
	</SidebarTooltip>
</div>
