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

export interface NameCellProps {
	name: string;
	href?: string;
	tile?: TileVisual & { label?: string };
	avatar?: boolean;
	secondary?: string | null;
	badge?: Snippet;
}
</script>

<script lang="ts">
import IconTile from '#lib/components/ui/avatar/icon-tile.svelte';
import IdentityTile from '#lib/components/ui/avatar/identity-tile.svelte';
import OverflowText from '#lib/components/ui/overflow/overflow-text.svelte';

let {
	name,
	href,
	tile,
	avatar = false,
	secondary,
	badge,
}: NameCellProps = $props();
</script>

<span class="flex min-w-0 items-center gap-3">
	{#if tile}
		<IconTile size="sm" {...tile} class="max-sm:hidden" />
	{:else if avatar}
		<IdentityTile {name} size="md" class="max-sm:hidden" />
	{/if}
	<span class="flex min-w-0 flex-col">
		<span class="flex min-w-0 items-center gap-x-2 gap-y-1 max-sm:flex-wrap">
			{#if href}
				<a
					{href}
					class="min-w-0 rounded-sm font-medium text-(--text-primary) underline-offset-4 outline-none hover-hover:underline focus-visible:focus-ring"
					onclick={(event) => event.stopPropagation()}
				>
					<OverflowText text={name} />
				</a>
			{:else}
				<OverflowText text={name} class="font-medium text-(--text-primary)" />
			{/if}
			{@render badge?.()}
		</span>
		{#if secondary}
			<OverflowText text={secondary} class="text-(--text-muted) text-xs" />
		{/if}
	</span>
</span>
