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
import type { ResourceRowAction } from './resource-row-action.ts';

export interface ResourceCardSelection {
	selected: boolean;
	selecting: boolean;
	onChange: (selected: boolean) => void;
	label: string;
}

export interface ResourceCardProps {
	id: string;
	href: string;
	title: string;
	description?: string | null;
	icon?: IconComponent;
	image?: string | null;
	bare?: boolean;
	meta?: Snippet;
	footer?: Snippet;
	actions?: readonly ResourceRowAction[];
	selection?: ResourceCardSelection;
}
</script>

<script lang="ts">
import IconTile from '#lib/components/ui/avatar/icon-tile.svelte';
import Checkbox from '#lib/components/ui/checkbox/checkbox.svelte';
import { cn } from '#lib/utils/utils.ts';
import { hasVisibleRowActions } from './resource-row-action.ts';
import ResourceRowActions from './resource-row-actions.svelte';

let {
	id,
	href,
	title,
	description,
	icon,
	image,
	bare,
	meta,
	footer,
	actions = [],
	selection,
}: ResourceCardProps = $props();
</script>

<article
	data-row-id={id}
	class={cn(
		'group/card group/row-actions relative flex min-h-28 min-w-0 flex-col gap-3 rounded-xl border border-border bg-surface-1 p-4 transition-colors duration-(--motion-quick) focus-within:bg-surface-3 hover-hover:bg-surface-3',
		selection?.selected && 'bg-surface-3'
	)}
>
	<div class="flex min-w-0 items-start gap-3">
		{#if icon}
			<IconTile size="sm" {icon} {image} {bare} />
		{/if}
		<div class="flex min-w-0 flex-1 flex-col gap-0.5 self-center">
			<a
				{href}
				class="truncate font-medium text-(--text-primary) text-sm leading-4 outline-none after:absolute after:inset-0 after:rounded-xl after:content-[''] focus-visible:after:focus-ring"
			>
				{title}
			</a>
			{#if description}
				<p class="truncate text-(--text-muted) text-xs">{description}</p>
			{/if}
		</div>
		{#if selection}
			<span
				class={cn(
					'relative z-10 flex transition-opacity duration-(--motion-quick)',
					selection.selected || selection.selecting
						? 'opacity-100'
						: 'opacity-0 focus-within:opacity-100 group-hover/card:opacity-100 pointer-coarse:opacity-100'
				)}
			>
				<Checkbox
					size="sm"
					checked={selection.selected}
					aria-label={selection.label}
					onCheckedChange={(checked) => selection.onChange(checked === true)}
				/>
			</span>
		{/if}
	</div>
	{#if meta}
		<div class="flex flex-wrap items-center gap-1.5">{@render meta()}</div>
	{/if}
	{#if footer || hasVisibleRowActions(actions)}
		<div
			class="mt-auto flex items-center gap-3 border-border border-t pt-2.5 text-(--text-muted) text-xs tabular-nums"
		>
			<div class="flex min-w-0 flex-1 items-center justify-between gap-4">
				{@render footer?.()}
			</div>
			{#if hasVisibleRowActions(actions)}
				<div class="relative z-10 -my-1 shrink-0">
					<ResourceRowActions {actions} label={`Actions for ${title}`} />
				</div>
			{/if}
		</div>
	{/if}
</article>
