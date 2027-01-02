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
	description: string;
	href: string;
}
</script>

<script lang="ts">
import IconTile from '#lib/components/ui/avatar/icon-tile.svelte';

let { tile, title, description, href }: NewServiceOptionProps = $props();
</script>

<li
	class="group relative flex min-w-0 items-center gap-3 surface-card surface-interactive px-4 py-3.5"
>
	{#if typeof tile === 'function'}
		{@render tile()}
	{:else}
		<IconTile {...tile} />
	{/if}
	<div class="flex min-w-0 flex-col gap-0.5">
		<a
			{href}
			class="truncate font-medium text-(--text-primary) text-sm outline-none after:absolute after:inset-0 after:rounded-2xl after:content-[''] focus-visible:after:focus-ring"
		>
			{title}
		</a>
		<p
			class="line-clamp-2 text-pretty text-(--text-muted) text-sm leading-snug"
		>
			{description}
		</p>
	</div>
</li>
