<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ModalSize } from './modal-entry.svelte.ts';

const Placement = {
	Center: 'center',
	Sheet: 'sheet',
} as const;

type Placement = (typeof Placement)[keyof typeof Placement];

const LAYER_CLASS = {
	[Placement.Center]:
		'items-end justify-center md:items-center md:pl-(--content-offset)',
	[Placement.Sheet]:
		'items-end justify-center md:items-stretch md:justify-end md:p-(--shell-gap)',
} as const satisfies Record<Placement, string>;

const PLACEMENT_FRAME_CLASS = {
	[Placement.Center]:
		'max-h-[92dvh] md:max-h-[84vh] md:data-[state=open]:zoom-in-99 md:data-[state=closed]:zoom-out-99',
	[Placement.Sheet]:
		'h-dvh md:h-full md:[--modal-radius:var(--shell-radius)] md:data-[state=open]:slide-in-from-right md:data-[state=closed]:slide-out-to-right',
} as const satisfies Record<Placement, string>;

const SIZE_CLASS = {
	sm: 'md:w-[90vw] md:max-w-110',
	md: 'md:w-[90vw] md:max-w-125',
	lg: 'md:w-[90vw] md:max-w-150',
	sheet: 'md:w-135 md:max-w-[calc(100vw-2*var(--shell-gap))]',
	'wide-sheet': 'md:w-180 md:max-w-[calc(100vw-2*var(--shell-gap))]',
} as const satisfies Record<ModalSize, string>;

const FRAME_CLASS =
	'pointer-events-auto flex min-h-0 flex-col rounded-(--modal-radius) border-(length:--frame-border) border-(--border-subtle) bg-bg p-(--frame-inset) text-(--text-primary) text-sm shadow-(--shadow-raised) outline-none [--modal-inner-radius:calc(var(--modal-radius)-var(--frame-inset)-var(--frame-border))] [--modal-radius:var(--frame-radius)] data-[state=closed]:pointer-events-none';
const DRAWER_CLASS =
	'max-md:w-full max-md:rounded-b-none max-md:border-b-0 max-md:pb-0 max-md:data-[state=open]:slide-in-from-bottom max-md:data-[state=closed]:slide-out-to-bottom';
const SURFACE_CLASS =
	"relative isolate flex min-h-0 flex-1 flex-col gap-y-(--frame-inset) outline-none before:absolute before:inset-x-0 before:top-0 before:bottom-0 before:-z-10 before:rounded-(--modal-inner-radius) before:bg-surface-1 before:content-[''] has-[>[data-modal-header]]:before:top-[calc(var(--modal-header-height)+var(--frame-inset))] max-md:pb-[env(safe-area-inset-bottom)] max-md:before:rounded-b-none";
const ENTER_EXCLUDED_SELECTOR =
	'[role="combobox"], [role="menu"], [role="listbox"], [data-enter-ignore]';
const OPEN_FLOATING_LAYER_SELECTOR =
	'[data-bits-floating-content-wrapper] [data-state="open"]';
const TOASTER_SELECTOR = '[data-sonner-toaster]';
const DOUBLE_CLICK_MILLISECONDS = 500;
</script>

<script lang="ts">
import { Dialog as DialogPrimitive } from 'bits-ui';
import { tick } from 'svelte';
import type { Attachment } from 'svelte/attachments';
import { on } from 'svelte/events';
import { focusMainContent } from '#lib/components/layouts/main-content.ts';
import { cn } from '#lib/utils/utils.ts';
import { onNavigate } from '$app/navigation';
import {
	ANIMATION_CLASSES,
	MODAL_ANIMATION_DURATION_CLASS,
	OVERLAY_ANIMATION_DURATION_CLASS,
} from './modal-animation.ts';
import { requestDismiss, requestOutsideDismiss } from './modal-dismiss.ts';
import type { ModalEntry } from './modal-entry.svelte.ts';
import ModalEntryScope from './modal-entry-scope.svelte';
import { focusModalContent, PRIMARY_ACTION_SELECTOR } from './modal-focus.ts';
import { modals } from './modal-stack.svelte.ts';

onNavigate(({ from, to }) => {
	if (to?.url.pathname !== from?.url.pathname) modals.closeAll();
});

const placement = $derived<Placement>(
	modals.sheet ? Placement.Sheet : Placement.Center
);

function focusWhenActive(entry: ModalEntry): Attachment<HTMLElement> {
	return (element) => {
		if (modals.top !== entry) return;
		void tick().then(() => focusModalContent(element));
	};
}

function handleEscapeKeydown(event: KeyboardEvent): void {
	event.preventDefault();
	requestDismiss();
}

async function releaseFocus(): Promise<void> {
	modals.closed();
	await tick();
	if (document.activeElement === document.body) focusMainContent();
}

let openedAt = 0;

$effect(() => {
	if (modals.shown) openedAt = performance.now();
});

function handleInteractOutside(event: PointerEvent): void {
	event.preventDefault();
	const { target, timeStamp } = event;
	if (timeStamp - openedAt < DOUBLE_CLICK_MILLISECONDS) return;
	if (target instanceof Element && target.closest(TOASTER_SELECTOR)) return;
	if (document.querySelector(OPEN_FLOATING_LAYER_SELECTOR)) return;
	requestOutsideDismiss();
}

function handleKeydown(event: KeyboardEvent): void {
	if (
		event.key !== 'Enter' ||
		event.isComposing ||
		event.defaultPrevented ||
		event.shiftKey ||
		event.altKey ||
		event.metaKey ||
		event.ctrlKey
	) {
		return;
	}
	const { target, currentTarget } = event;
	if (
		!(target instanceof HTMLInputElement) ||
		target.closest(ENTER_EXCLUDED_SELECTOR) ||
		!(currentTarget instanceof HTMLElement)
	) {
		return;
	}
	const primary = currentTarget.querySelector<HTMLElement>(
		PRIMARY_ACTION_SELECTOR
	);
	if (!primary) return;
	event.preventDefault();
	primary.click();
}
</script>

<DialogPrimitive.Root
	bind:open={
		() => modals.shown,
		(open) => {
	if (!open) requestDismiss();
}
	}
	onOpenChangeComplete={(open) => {
		if (!open) void releaseFocus();
	}}
>
	<DialogPrimitive.Portal>
		<DialogPrimitive.Overlay
			class={cn(
				'fixed inset-0 z-(--z-modal) bg-black/70 data-[state=closed]:pointer-events-none',
				ANIMATION_CLASSES,
				OVERLAY_ANIMATION_DURATION_CLASS
			)}
		/>
		<DialogPrimitive.Content
			class={cn(
				FRAME_CLASS,
				SIZE_CLASS[modals.size],
				PLACEMENT_FRAME_CLASS[placement],
				DRAWER_CLASS,
				ANIMATION_CLASSES,
				MODAL_ANIMATION_DURATION_CLASS
			)}
			onEscapeKeydown={handleEscapeKeydown}
			onInteractOutside={handleInteractOutside}
			onOpenAutoFocus={(event) => event.preventDefault()}
		>
			{#snippet child({ props })}
				<div
					class={cn(
						'pointer-events-none fixed inset-0 z-(--z-modal) flex',
						LAYER_CLASS[placement]
					)}
				>
					<div
						{...props}
						{@attach (element) => on(element, 'keydown', handleKeydown)}
					>
						<div
							aria-hidden="true"
							class="mx-auto my-1.5 h-1 w-9 shrink-0 rounded-full bg-surface-7 md:hidden"
						></div>
						{#each modals.view.entries as entry (entry.id)}
							{@const active = entry === modals.view.top}
							<div
								class={SURFACE_CLASS}
								hidden={!active}
								inert={!active}
								tabindex="-1"
								data-modal-active={active ? '' : undefined}
								{@attach focusWhenActive(entry)}
							>
								<ModalEntryScope {entry} />
							</div>
						{/each}
					</div>
				</div>
			{/snippet}
		</DialogPrimitive.Content>
	</DialogPrimitive.Portal>
</DialogPrimitive.Root>
