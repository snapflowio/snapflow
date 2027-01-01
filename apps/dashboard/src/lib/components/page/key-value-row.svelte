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

export interface KeyValueRowProps {
	label: string | Snippet;
	info?: string;
	value?: string | number | bigint | null | Snippet;
	children?: Snippet;
	mono?: boolean;
	copy?: string | null;
	copyLabel?: string;
	action?: Snippet;
	href?: string;
	empty?: string;
	class?: ClassValue;
}

const EMPTY_VALUE = '—';
const COPY_LABEL = 'Copy';
const HOVER_REVEAL_CLASS =
	'opacity-0 transition-opacity duration-(--motion-quick) group-hover/kv:opacity-100 group-focus-within/kv:opacity-100 pointer-coarse:opacity-100';
</script>

<script lang="ts">
import { CopyToClipboard } from '#lib/components/ui/clipboard/copy-to-clipboard.svelte.ts';
import { cn } from '#lib/utils/utils.ts';
import Check from '~icons/keyline-icons/check-two-tone';
import Copy from '~icons/keyline-icons/copy-two-tone';
import InfoTooltip from './info-tooltip.svelte';
import { keyValueListScope } from './key-value-list-context.ts';

let {
	label,
	info,
	value,
	children,
	mono = false,
	copy,
	copyLabel,
	action,
	href,
	empty = EMPTY_VALUE,
	class: className,
}: KeyValueRowProps = $props();

const infoLabel = $derived(
	typeof label === 'string' ? `About ${label}` : undefined
);
const copyName = $derived(
	copyLabel ??
		(typeof label === 'string' ? `${COPY_LABEL} ${label}` : COPY_LABEL)
);
const scope = keyValueListScope();
const clipboard = new CopyToClipboard();
const termTag = scope ? 'dt' : 'div';
const valueTag = scope ? 'dd' : 'div';
const framed = $derived(scope?.framed ?? false);
const hasValue = $derived(
	value !== undefined && value !== null && value !== ''
);
</script>

{#snippet valueContent()}
	{#if children}
		{@render children()}
	{:else if typeof value === 'function'}
		{@render value()}
	{:else if hasValue}
		{String(value)}
	{:else}
		<span class="text-(--text-subtle)">{empty}</span>
	{/if}
{/snippet}

<div
	data-kv-row=""
	class={cn(
		'group/kv flex min-w-0 items-baseline justify-between gap-4 text-sm',
		framed ? 'px-(--card-padding) py-2.5' : 'py-2',
		className
	)}
>
	<svelte:element
		this={termTag}
		data-kv-label=""
		class={cn(
			'wrap-break-word flex min-w-0 max-w-1/2 shrink-0 items-center gap-1 text-(--text-muted)'
		)}
	>
		{#if typeof label === 'string'}
			{label}
		{:else}
			{@render label()}
		{/if}
		{#if info}
			<InfoTooltip content={info} label={infoLabel} />
		{/if}
	</svelte:element>
	<svelte:element
		this={valueTag}
		data-kv-value=""
		class={cn('flex min-w-0 flex-1 items-center justify-end gap-2 text-right')}
	>
		<div
			class={cn(
				'min-w-0 text-(--text-primary) text-sm tabular-nums',
				mono ? 'truncate font-mono font-normal text-xs' : 'wrap-break-word'
			)}
			title={mono && typeof value === 'string' ? value : undefined}
		>
			{#if href}
				<a
					{href}
					class="underline-offset-4 hover-hover:text-(--text-primary) hover-hover:underline"
				>
					{@render valueContent()}
				</a>
			{:else}
				{@render valueContent()}
			{/if}
		</div>
		{#if copy}
			<button
				type="button"
				aria-label={clipboard.label(copyName)}
				class={cn(
					"relative inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-sm text-(--text-icon) outline-none before:absolute before:-inset-1 before:content-[''] hover-hover:text-(--text-primary) focus-visible:focus-ring",
					!clipboard.copied && HOVER_REVEAL_CLASS
				)}
				onclick={() => void clipboard.copy(copy)}
			>
				{#if clipboard.copied}
					<Check class="size-3.5" />
				{:else}
					<Copy class="size-3.5" />
				{/if}
			</button>
		{/if}
		{#if action}
			<div class="shrink-0">{@render action()}</div>
		{/if}
	</svelte:element>
</div>
