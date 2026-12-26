<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ClassValue } from 'svelte/elements';
import type { IconComponent } from '#lib/components/icons/icon-component.ts';

export type IconTileSize = 'xs' | 'sm' | 'md';

export interface TileVisual {
	icon: IconComponent;
	image?: string | null;
	bare?: boolean;
}

export interface IconTileProps extends TileVisual {
	size?: IconTileSize;
	label?: string;
	class?: ClassValue;
}

const SIZE_CLASS: Record<
	IconTileSize,
	{ tile: string; icon: string; logo: string }
> = {
	xs: { tile: 'size-6 rounded-md', icon: 'size-3.5', logo: 'size-5' },
	sm: { tile: 'size-8 rounded-lg', icon: 'size-4', logo: 'size-6' },
	md: { tile: 'size-10 rounded-xl', icon: 'size-5', logo: 'size-8' },
};
</script>

<script lang="ts">
import { ICON_STROKE_WIDTH } from '#lib/components/icons/icon-component.ts';
import { cn } from '#lib/utils/utils.ts';

let {
	icon: Icon,
	image,
	bare = false,
	size = 'md',
	label,
	class: className,
}: IconTileProps = $props();

const logo = $derived(bare && !image);
const tileClass = $derived(
	cn(
		'flex shrink-0 items-center justify-center',
		!logo && 'border border-border bg-surface-3 text-(--text-icon)',
		SIZE_CLASS[size].tile,
		image && 'overflow-hidden',
		className
	)
);
</script>

{#snippet glyph()}
	{#if image}
		<img src={image} alt="" class="size-full object-contain">
	{:else if logo}
		<Icon class={SIZE_CLASS[size].logo} />
	{:else}
		<Icon class={SIZE_CLASS[size].icon} strokeWidth={ICON_STROKE_WIDTH} />
	{/if}
{/snippet}

{#if label}
	<span role="img" aria-label={label} title={label} class={tileClass}>
		{@render glyph()}
	</span>
{:else}
	<span aria-hidden="true" class={tileClass}>{@render glyph()}</span>
{/if}
