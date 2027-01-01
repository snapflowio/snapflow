<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const ICON_BUTTON_CLASS =
	'relative inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full p-0 text-(--text-subtle) outline-none transition-colors duration-(--motion-quick) hover-hover:bg-surface-active hover-hover:text-(--text-muted) focus-visible:focus-ring disabled:pointer-events-none disabled:opacity-50';
</script>

<script lang="ts">
import { Dialog as DialogPrimitive } from 'bits-ui';
import type { Snippet } from 'svelte';
import { cn } from '#lib/utils/utils.ts';
import ChevronLeft from '~icons/keyline-icons/chevron-left-two-tone';
import X from '~icons/keyline-icons/x-two-tone';
import { requestDismiss } from './modal-dismiss.ts';
import { ModalKind, useModal } from './modal-entry.svelte.ts';
import { modals } from './modal-stack.svelte.ts';

interface ModalHeaderProps {
	back?: () => void;
	step?: string;
	actions?: Snippet;
	children?: Snippet;
}

let { back, step, actions, children }: ModalHeaderProps = $props();

const modal = useModal();
const backAction = $derived(
	back ??
		(modal.kind === ModalKind.Takeover && modals.base !== null
			? () => modal.settle()
			: undefined)
);
const titleClass = $derived(
	cn(
		'min-w-0 truncate font-normal text-sm',
		modals.sheet ? 'text-(--text-primary)' : 'text-(--text-subtle)'
	)
);
</script>

<div
	data-modal-header=""
	class={cn(
		'flex h-(--modal-header-height) min-w-0 shrink-0 items-center gap-1 pr-1',
		backAction ? 'pl-1' : 'pl-4'
	)}
>
	{#if backAction}
		<button
			type="button"
			class={ICON_BUTTON_CLASS}
			disabled={modal.pending}
			onclick={backAction}
		>
			<ChevronLeft class="size-4" />
			<span class="sr-only">Back</span>
		</button>
	{/if}
	{#if modals.top === modal}
		<DialogPrimitive.Title>
			{#snippet child({ props })}
				<h2 {...props} class={titleClass}>{@render children?.()}</h2>
			{/snippet}
		</DialogPrimitive.Title>
	{:else}
		<h2 class={titleClass}>{@render children?.()}</h2>
	{/if}
	<div class="ml-auto flex shrink-0 items-center gap-0.5">
		{#if step}
			<span class="px-2 text-(--text-muted) text-xs">{step}</span>
		{/if}
		{@render actions?.()}
		<button
			type="button"
			class={ICON_BUTTON_CLASS}
			disabled={modal.locked}
			onclick={requestDismiss}
		>
			<X class="size-4" />
			<span class="sr-only">Close</span>
		</button>
	</div>
</div>
