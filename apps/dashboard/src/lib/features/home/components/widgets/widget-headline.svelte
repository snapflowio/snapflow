<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { Snippet } from 'svelte';
import { EMPTY_CELL_PLACEHOLDER } from '#lib/components/resource/table/resource-table.ts';
import Skeleton from '#lib/components/ui/skeleton/skeleton.svelte';

interface WidgetHeadlineProps {
	ready: boolean;
	available?: boolean;
	caption?: string | null;
	trailing?: Snippet;
	children: Snippet;
}

let {
	ready,
	available = true,
	caption,
	trailing,
	children,
}: WidgetHeadlineProps = $props();
</script>

<span class="flex min-w-0 items-baseline gap-x-3">
	{#if !available}
		<span class="text-(--text-disabled)">{EMPTY_CELL_PLACEHOLDER}</span>
	{:else if !ready}
		<Skeleton class="h-[1.25em] w-28" />
	{:else}
		<span class="truncate tabular-nums" aria-live="polite">
			{@render children()}
		</span>
		{#if caption}
			<span class="truncate text-(--text-muted) text-sm">{caption}</span>
		{/if}
		{@render trailing?.()}
	{/if}
</span>
