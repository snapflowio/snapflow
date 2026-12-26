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

export const ModalFooterFocus = {
	Primary: 'primary',
	Cancel: 'cancel',
} as const;

export type ModalFooterFocus =
	(typeof ModalFooterFocus)[keyof typeof ModalFooterFocus];

const CANCEL_LABEL = 'Cancel';

interface ModalFooterProps {
	leading?: Snippet;
	secondary?: Snippet;
	primary?: Snippet;
	cancel?: boolean;
	cancelLabel?: string;
	focus?: ModalFooterFocus;
}
</script>

<script lang="ts">
import Chip from '#lib/components/ui/chip/chip.svelte';
import { cn } from '#lib/utils/utils.ts';
import { requestDismiss } from './modal-dismiss.ts';
import { useModal } from './modal-entry.svelte.ts';
import { modals } from './modal-stack.svelte.ts';

let {
	leading,
	secondary,
	primary,
	cancel = true,
	cancelLabel = CANCEL_LABEL,
	focus = ModalFooterFocus.Primary,
}: ModalFooterProps = $props();

const modal = useModal();
const showCancel = $derived(secondary === undefined && cancel);
const buttons = $derived(
	Number(showCancel || secondary !== undefined) + Number(primary !== undefined)
);
</script>

<div
	class={cn(
		'flex shrink-0 flex-col',
		modals.sheet &&
			'border-transparent border-t peer-data-[scroll-fade-bottom]/modal-body:border-border'
	)}
>
	<div
		class={cn(
			'flex items-center gap-2 px-6 pt-2 pb-6 max-md:flex-col max-md:items-stretch',
			leading ? 'justify-between' : 'justify-end'
		)}
	>
		{#if leading}
			<div
				class="flex min-w-0 flex-wrap items-center gap-2 text-(--text-muted) text-xs"
			>
				{@render leading()}
			</div>
		{/if}
		{#if buttons > 0}
			<div
				class={cn(
					'ml-auto flex shrink-0 gap-2 max-md:ml-0 max-md:grid max-md:w-full max-md:[&_:is(button,a)]:w-full',
					buttons === 1 ? 'max-md:grid-cols-1' : 'max-md:grid-cols-2'
				)}
			>
				{#if showCancel}
					<span
						class="contents"
						data-modal-focus={focus === ModalFooterFocus.Cancel
							? ''
							: undefined}
					>
						<Chip disabled={modal.locked} onclick={requestDismiss}>
							{cancelLabel}
						</Chip>
					</span>
				{:else if secondary}
					<span
						class="contents"
						data-modal-focus={focus === ModalFooterFocus.Cancel
							? ''
							: undefined}
					>
						{@render secondary()}
					</span>
				{/if}
				{#if primary}
					<span
						class="contents"
						data-modal-primary=""
						data-modal-focus={focus === ModalFooterFocus.Primary
							? ''
							: undefined}
					>
						{@render primary()}
					</span>
				{/if}
			</div>
		{/if}
	</div>
</div>
