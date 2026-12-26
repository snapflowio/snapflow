<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
export type StatSize = 'sm' | 'md' | 'lg';

const VALUE_CLASS: Record<StatSize, string> = {
	sm: 'text-base text-(--text-primary) tabular-nums',
	md: 'heading-xs tabular-nums',
	lg: 'heading-m',
};
const UNIT_CLASS: Record<StatSize, string> = {
	sm: 'text-sm',
	md: 'text-sm',
	lg: 'text-base',
};
const SKELETON_CLASS: Record<StatSize, string> = {
	sm: 'h-6 w-24',
	md: 'h-8 w-28',
	lg: 'h-11 w-36',
};
const GAP_CLASS: Record<StatSize, string> = {
	sm: 'gap-y-1',
	md: 'gap-y-2',
	lg: 'gap-y-3',
};
const LINK_CLASS =
	'outline-none transition-colors duration-(--motion-quick) hover-hover:border-border-strong hover-hover:bg-surface-3 focus-visible:focus-ring-inset';
</script>

<script lang="ts">
import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right';
import type { Snippet } from 'svelte';
import type { ClassValue } from 'svelte/elements';
import InfoTooltip from '#lib/components/page/info-tooltip.svelte';
import EmptyCell from '#lib/components/resource/table/empty-cell.svelte';
import Skeleton from '#lib/components/ui/skeleton/skeleton.svelte';
import { cn } from '#lib/utils/utils.ts';

interface StatProps {
	label: string;
	context?: string;
	info?: string;
	value?: string | null;
	unit?: string | null;
	caption?: string | null;
	size?: StatSize;
	href?: string;
	hrefLabel?: string;
	loading?: boolean;
	unavailable?: boolean;
	status?: Snippet;
	trailing?: Snippet;
	actions?: Snippet;
	children?: Snippet;
	body?: Snippet;
	footer?: Snippet;
	class?: ClassValue;
}

let {
	label,
	context,
	info,
	value,
	unit,
	caption,
	size = 'md',
	href,
	hrefLabel,
	loading = false,
	unavailable = false,
	status,
	trailing,
	actions,
	children,
	body,
	footer,
	class: className,
}: StatProps = $props();

const wholeLink = $derived(
	href !== undefined && !body && !footer && !actions && !info
);
const rootClass = $derived(
	cn(
		'group/stat relative flex min-w-0 flex-col',
		GAP_CLASS[size],
		wholeLink && LINK_CLASS,
		className
	)
);
</script>

{#snippet header()}
	<div class="flex min-h-6 min-w-0 items-center justify-between gap-3">
		<div class="flex min-w-0 items-center gap-x-2">
			<span class="truncate text-(--text-muted) text-sm">{label}</span>
			{#if info}
				<InfoTooltip content={info} label={`About ${label}`} />
			{/if}
			{#if context}
				<span
					class="shrink-0 truncate rounded-full border border-border px-2 text-(--text-subtle) text-xs leading-5"
				>
					{context}
				</span>
			{/if}
		</div>
		{#if actions}
			<div class="-my-1 flex shrink-0 items-center gap-2">
				{@render actions()}
			</div>
		{:else if wholeLink}
			<ArrowUpRight
				aria-hidden="true"
				class="size-4 shrink-0 text-(--text-subtle) transition-[color,translate] duration-(--motion-quick) group-hover/stat:translate-x-0.5 group-hover/stat:-translate-y-0.5 group-hover/stat:text-(--text-primary)"
			/>
		{:else if href}
			<a
				{href}
				aria-label={hrefLabel ?? label}
				class="-m-1 flex size-6 shrink-0 items-center justify-center rounded-full text-(--text-subtle) outline-none transition-colors duration-(--motion-quick) focus-visible:focus-ring hover-hover:bg-surface-5 hover-hover:text-(--text-primary)"
			>
				<ArrowUpRight class="size-4" />
			</a>
		{/if}
	</div>
{/snippet}

{#snippet figure()}
	<div class="flex min-w-0 items-center gap-x-2.5">
		{#if unavailable}
			<span class={VALUE_CLASS[size]}><EmptyCell /></span>
		{:else if loading}
			<Skeleton class={SKELETON_CLASS[size]} />
		{:else}
			{@render status?.()}
			{#if unit && (children || value)}
				<span
					class={cn('flex min-w-0 items-baseline gap-x-1.5', VALUE_CLASS[size])}
				>
					<span class="min-w-0 truncate">
						{#if children}
							{@render children()}
						{:else}
							{value}
						{/if}
					</span>
					<span
						class={cn(
							'shrink-0 font-normal text-(--text-muted)',
							UNIT_CLASS[size]
						)}
					>
						{unit}
					</span>
				</span>
			{:else}
				<div class={cn('min-w-0', !trailing && 'flex-1', VALUE_CLASS[size])}>
					{#if children}
						{@render children()}
					{:else if value}
						<span class="block truncate">{value}</span>
					{:else}
						<EmptyCell />
					{/if}
				</div>
			{/if}
			{@render trailing?.()}
		{/if}
	</div>
{/snippet}

{#snippet content()}
	{@render header()}
	<div class="flex min-w-0 flex-col gap-y-1">
		{@render figure()}
		{#if caption && !loading}
			<p class="truncate text-(--text-subtle) text-sm">{caption}</p>
		{/if}
	</div>
	{#if body}
		<div class="flex min-w-0 flex-1 flex-col gap-y-2 pt-1">
			{@render body()}
		</div>
	{/if}
	{#if footer && !loading}
		<div
			class="mt-auto flex min-w-0 flex-col gap-y-2 pt-2 text-(--text-muted) text-sm"
		>
			{@render footer()}
		</div>
	{/if}
{/snippet}

{#if wholeLink}
	<a {href} data-stat="" class={rootClass}>
		{@render content()}
		{#if hrefLabel}
			<span class="sr-only">{hrefLabel}</span>
		{/if}
	</a>
{:else}
	<div data-stat="" class={rootClass}>
		{@render content()}
	</div>
{/if}
