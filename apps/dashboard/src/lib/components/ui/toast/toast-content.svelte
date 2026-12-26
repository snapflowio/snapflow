<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const DEFAULT_VARIANT = 'default';
</script>

<script lang="ts">
import X from '@lucide/svelte/icons/x';
import type { Attachment } from 'svelte/attachments';
import { on } from 'svelte/events';
import Chip from '#lib/components/ui/chip/chip.svelte';
import IconButton from '#lib/components/ui/icon-button.svelte';
import Spinner from '#lib/components/ui/spinner.svelte';
import { cn } from '#lib/utils/utils.ts';
import { goto } from '$app/navigation';
import type { ToastAction, ToastInput } from './toast-model.ts';
import { VARIANT_INDICATOR } from './toast-variants.ts';

interface ToastContentProps {
	toast: ToastInput;
	closeToast?: () => void;
}

let { toast: t, closeToast }: ToastContentProps = $props();

const indicator = $derived(VARIANT_INDICATOR[t.variant ?? DEFAULT_VARIANT]);

const scrollsWithoutSwipe: Attachment<HTMLElement> = (node) =>
	on(node, 'pointerdown', (event) => {
		if (node.scrollHeight > node.clientHeight) event.stopPropagation();
	});

function runAction(selected: ToastAction): void {
	if ('to' in selected) void goto(selected.to);
	else selected.onClick();
	closeToast?.();
}
</script>

<div class="flex items-start gap-2.5 p-3">
	<span class="flex h-6 shrink-0 items-center">
		{#if indicator.kind === 'spinner'}
			<Spinner />
		{:else}
			<indicator.icon class={cn('size-4 shrink-0', indicator.iconColor)} />
		{/if}
	</span>
	<div class="flex min-w-0 flex-1 flex-col gap-0.5 py-0.5">
		<p
			class="wrap-anywhere text-pretty font-medium text-(--text-primary) text-sm leading-5"
		>
			{t.message}
		</p>
		{#if t.description}
			<p
				{@attach scrollsWithoutSwipe}
				class="wrap-anywhere max-h-30 touch-pan-y overflow-y-auto overscroll-contain text-pretty text-(--text-muted) text-sm leading-5"
			>
				{t.description}
			</p>
		{/if}
		{#if t.action}
			{const action = $derived(t.action)}
			<Chip
				variant="secondary"
				size="compact"
				onclick={() => runAction(action)}
				class="mt-1.5 self-start"
			>
				{action.label}
			</Chip>
		{/if}
	</div>
	<IconButton
		label="Dismiss notification"
		icon={X}
		tooltip={false}
		onclick={closeToast}
		class="shrink-0"
	/>
</div>
