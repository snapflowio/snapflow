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
import type { ClassValue } from 'svelte/elements';
import type { IconComponent } from '#lib/components/icons/icon-component.ts';

export type SectionCardBody = 'padded' | 'flush';

type TextContent = string | Snippet;

export interface SectionCardProps {
	title?: string;
	description?: TextContent;
	info?: TextContent;
	icon?: IconComponent;
	accessory?: Snippet;
	actions?: Snippet;
	tabs?: Snippet;
	body?: SectionCardBody;
	footer?: Snippet;
	footerNote?: TextContent;
	loading?: boolean;
	id?: string;
	class?: ClassValue;
	children: Snippet;
}

const ROWS_DIVIDED_CLASS =
	'[&>[data-settings-row]+[data-settings-row]]:border-border [&>[data-settings-row]+[data-settings-row]]:border-t';

const BODY_CLASS: Record<SectionCardBody, string> = {
	padded: `${ROWS_DIVIDED_CLASS} has-[>[data-settings-row]]:*:px-6 has-[>[data-settings-row]]:*:py-4 not-has-[>[data-settings-row]]:gap-4 not-has-[>[data-settings-row]]:px-6 not-has-[>[data-settings-row]]:pb-6`,
	flush: `${ROWS_DIVIDED_CLASS} [&>[data-settings-row]]:px-6 [&>[data-settings-row]]:py-4`,
};

const BODY_BELOW_HEADER_CLASS: Record<SectionCardBody, string> = {
	padded:
		'has-[>[data-settings-row]]:border-border has-[>[data-settings-row]]:border-t',
	flush: 'border-border border-t',
};

const BODY_WITHOUT_HEADER_CLASS: Record<SectionCardBody, string> = {
	padded: 'not-has-[>[data-settings-row]]:pt-6',
	flush: '',
};
</script>

<script lang="ts">
import InfoTooltip from '#lib/components/page/info-tooltip.svelte';
import IconTile from '#lib/components/ui/avatar/icon-tile.svelte';
import Skeleton from '#lib/components/ui/skeleton/skeleton.svelte';
import { cn } from '#lib/utils/utils.ts';

let {
	title,
	description,
	info,
	icon,
	accessory,
	actions,
	tabs,
	body = 'padded',
	footer,
	footerNote,
	loading = false,
	id,
	class: className,
	children,
}: SectionCardProps = $props();

const titleId = $props.id();
const hasHeading = $derived(
	Boolean(title || icon || info || accessory || actions)
);
const hasHeader = $derived(Boolean(hasHeading || description || tabs));
</script>

{#snippet text(content: TextContent)}
	{#if typeof content === 'string'}
		{content}
	{:else}
		{@render content()}
	{/if}
{/snippet}

<section
	{id}
	data-section-card=""
	aria-labelledby={title ? titleId : undefined}
	class={cn(
		'@container/card flex min-w-0 shrink-0 flex-col overflow-hidden rounded-2xl border border-border bg-surface-1',
		className
	)}
>
	{#if hasHeader}
		<div class="flex min-w-0 flex-col gap-3 px-6 pt-6 pb-4">
			{#if hasHeading}
				<div class="flex min-w-0 items-start justify-between gap-4">
					<div class="flex min-w-0 items-center gap-3">
						{#if icon}
							<IconTile {icon} size="sm" />
						{/if}
						{#if title}
							<h2 id={titleId} class="truncate heading-xxs">{title}</h2>
						{/if}
						{#if info}
							<InfoTooltip content={info} label={title && `About ${title}`} />
						{/if}
						{@render accessory?.()}
					</div>
					{#if actions}
						<div class="flex shrink-0 items-center gap-2">
							{@render actions()}
						</div>
					{/if}
				</div>
			{/if}
			{#if description}
				<div class="text-pretty text-(--text-muted) text-sm leading-snug">
					{@render text(description)}
				</div>
			{/if}
			{@render tabs?.()}
		</div>
	{/if}
	<div
		class={cn(
			'flex min-w-0 flex-col',
			BODY_CLASS[body],
			hasHeader
				? BODY_BELOW_HEADER_CLASS[body]
				: BODY_WITHOUT_HEADER_CLASS[body]
		)}
	>
		{#if loading}
			<div class={cn(body === 'flush' && 'px-6 py-4')}>
				<Skeleton class="h-24 rounded-xl" />
			</div>
		{:else}
			{@render children()}
		{/if}
	</div>
	{#if footer || footerNote}
		<div
			class="flex min-h-14 flex-wrap items-center justify-between gap-3 border-border border-t bg-surface-3 px-6 py-3"
		>
			{#if footerNote}
				<div class="min-w-0 text-pretty text-(--text-muted) text-sm">
					{@render text(footerNote)}
				</div>
			{/if}
			{#if footer}
				<div class="ml-auto flex items-center gap-2">{@render footer()}</div>
			{/if}
		</div>
	{/if}
</section>
