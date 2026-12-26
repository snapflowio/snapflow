<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { IconComponent } from '#lib/components/icons/icon-component.ts';
import type { TileVisual } from '#lib/components/ui/avatar/icon-tile.svelte';
import type { ResourceCrumbSibling } from './resource-crumb-switcher.svelte';

export interface ResourceCrumb {
	label: string;
	href?: string;
	icon?: IconComponent;
	tile?: TileVisual;
	switcher?: {
		label: string;
		siblings: readonly ResourceCrumbSibling[];
	};
}

const SINGLE_SIBLING = 1;

interface ResourceBreadcrumbsProps {
	crumbs: readonly ResourceCrumb[];
}

const PARENT_CRUMB_CLASS =
	'inline-flex min-w-0 items-center gap-2 rounded-md text-(--text-subtle) text-sm outline-none transition-colors duration-(--motion-quick) hover-hover:text-(--text-primary) focus-visible:focus-ring';
const CURRENT_CRUMB_CLASS =
	'inline-flex min-w-0 items-center gap-2 text-(--text-primary) text-sm';
</script>

<script lang="ts">
import IconTile from '#lib/components/ui/avatar/icon-tile.svelte';
import OverflowText from '#lib/components/ui/overflow/overflow-text.svelte';
import { cn } from '#lib/utils/utils.ts';
import ResourceCrumbSwitcher from './resource-crumb-switcher.svelte';

let { crumbs }: ResourceBreadcrumbsProps = $props();

const lastIndex = $derived(crumbs.length - 1);
</script>

{#snippet separator(current: boolean)}
	<span
		aria-hidden="true"
		class={[
			'mx-2 shrink-0 select-none text-(--text-disabled) text-sm',
			!current && 'max-md:hidden @max-3xl/workspace-header:hidden',
		]}
		>/</span
	>
{/snippet}

<nav aria-label="Breadcrumb" class="flex min-w-0 items-center">
	<ol class="flex min-w-0 items-center">
		{#each crumbs as crumb, index (`${index}-${crumb.label}`)}
			{const current = $derived(index === lastIndex)}
			<li
				class={cn(
					'flex min-w-0 items-center',
					!current && 'max-w-48 shrink-[20]',
					index < lastIndex - 1 &&
						'max-md:hidden @max-3xl/workspace-header:hidden'
				)}
				aria-current={current ? 'page' : undefined}
			>
				{#if index > 0}
					{@render separator(current)}
				{/if}
				{#if crumb.href && !current}
					<a href={crumb.href} class={PARENT_CRUMB_CLASS}>
						{#if crumb.icon}
							<crumb.icon class="size-4 shrink-0" />
						{/if}
						<OverflowText text={crumb.label} />
					</a>
				{:else}
					<span class={current ? CURRENT_CRUMB_CLASS : PARENT_CRUMB_CLASS}>
						{#if crumb.tile}
							<IconTile {...crumb.tile} size="xs" />
						{:else if crumb.icon}
							<crumb.icon class="size-4 shrink-0 text-(--text-muted)" />
						{/if}
						<OverflowText text={crumb.label} />
					</span>
				{/if}
				{#if crumb.switcher && crumb.switcher.siblings.length > SINGLE_SIBLING}
					<ResourceCrumbSwitcher {...crumb.switcher} />
				{/if}
			</li>
		{/each}
	</ol>
</nav>
