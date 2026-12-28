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
import type { TileVisual } from '#lib/components/ui/avatar/icon-tile.svelte';

interface NewServiceOptionProps {
	tile: TileVisual | Snippet;
	title: string;
	source: string;
	description: string;
	href: string;
}
</script>

<script lang="ts">
import ArrowRight from '@lucide/svelte/icons/arrow-right';
import IconTile from '#lib/components/ui/avatar/icon-tile.svelte';

let { tile, title, source, description, href }: NewServiceOptionProps =
	$props();
</script>

<li
	class="group relative flex min-h-36 min-w-0 flex-col gap-3 rounded-xl border border-border bg-surface-3 p-4 transition-colors duration-(--motion-quick) hover-hover:bg-surface-5"
>
	<div class="flex min-w-0 items-start gap-3">
		{#if typeof tile === 'function'}
			{@render tile()}
		{:else}
			<IconTile size="sm" {...tile} />
		{/if}
		<div class="flex min-w-0 flex-col gap-0.5">
			<a
				{href}
				class="truncate font-medium text-(--text-primary) text-sm leading-4 outline-none after:absolute after:inset-0 after:rounded-xl after:content-[''] focus-visible:after:focus-ring"
			>
				{title}
			</a>
			<span class="truncate text-(--text-muted) text-xs">{source}</span>
		</div>
	</div>
	<p class="line-clamp-3 text-pretty text-(--text-muted) text-sm">
		{description}
	</p>
	<span
		class="mt-auto flex items-center gap-1.5 font-medium text-(--text-primary) text-sm"
	>
		Configure
		<ArrowRight class="size-3.5" />
	</span>
</li>
