<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Component } from 'svelte';
import type { ConfirmOptions } from './confirm.ts';
import type { ModalResult } from './modal-entry.svelte.ts';

const CANCEL_LABEL = 'Cancel';
const ACKNOWLEDGE_LABEL = "I understand this can't be undone";
const UNACKNOWLEDGED_REASON = 'Confirm that you understand first';

function unconfirmedReason(typeName: string): string {
	return `Type ${typeName} to confirm`;
}

interface ConfirmViewProps extends ModalResult<boolean> {
	options: ConfirmOptions;
}
</script>

<script lang="ts">
import LabeledCheckbox from '#lib/components/ui/checkbox/labeled-checkbox.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import { cn } from '#lib/utils/utils.ts';
import { ACKNOWLEDGE_FRICTION, ConfirmTone } from './confirm-options.ts';
import ModalBody from './modal-body.svelte';
import { useModal } from './modal-entry.svelte.ts';
import ModalFooter, { ModalFooterFocus } from './modal-footer.svelte';
import ModalHeader from './modal-header.svelte';

let { options }: ConfirmViewProps = $props();

const modal = useModal<boolean>();
const nameInputId = $props.id();
let acknowledged = $state(false);
let typedName = $state('');
const danger = $derived(options.tone === ConfirmTone.Danger);
const frictionReason = $derived.by(() => {
	const friction = options.friction;
	if (friction === undefined) return null;
	if (friction === ACKNOWLEDGE_FRICTION) {
		return acknowledged ? null : UNACKNOWLEDGED_REASON;
	}
	return typedName.trim() === friction.typeName
		? null
		: unconfirmedReason(friction.typeName);
});
const disabledReason = $derived(
	options.disabledReason?.() || frictionReason || null
);
const details = $derived(options.details);

async function submit(): Promise<void> {
	if (disabledReason !== null || modal.pending) return;
	const action = options.action;
	if (!action) {
		modal.settle(true);
		return;
	}
	let done = false;
	await modal.run(async () => {
		await action();
		done = true;
	}, options.failure ?? null);
	if (done) modal.settle(true);
}
</script>

<ModalHeader>{options.title}</ModalHeader>
<ModalBody class="gap-4">
	{#if options.text}
		<p class="wrap-break-word text-(--text-muted) text-sm">
			{#if typeof options.text === 'string'}
				{options.text}
			{:else}
				{#each options.text as segment}
					{#if typeof segment === 'string'}
						{segment}
					{:else if segment}
						{#if segment.bold}
							<strong
								class={cn(
									'font-medium',
									segment.error && 'text-(--text-error)'
								)}
								>{segment.text}</strong
							>
						{:else if segment.error}
							<span class="text-(--text-error)">{segment.text}</span>
						{:else}
							{segment.text}
						{/if}
					{/if}
				{/each}
			{/if}
		</p>
	{/if}
	{#if typeof details === 'function'}
		{@render details()}
	{:else if details}
		{@const Details = details.component as Component<Record<string, unknown>>}
		<Details {...details.props} />
	{/if}
	{#if options.friction === ACKNOWLEDGE_FRICTION}
		<LabeledCheckbox bind:checked={acknowledged}>
			{ACKNOWLEDGE_LABEL}
		</LabeledCheckbox>
	{:else if options.friction}
		<div class="flex flex-col gap-2">
			<label for={nameInputId} class="text-(--text-muted) text-sm">
				Type
				<span class="font-mono text-(--text-primary)"
					>{options.friction.typeName}</span
				>
				to confirm
			</label>
			<ChipInput
				id={nameInputId}
				bind:value={typedName}
				autocomplete="off"
				spellcheck={false}
			/>
		</div>
	{/if}
</ModalBody>
<ModalFooter
	cancelLabel={options.cancelLabel ?? CANCEL_LABEL}
	focus={danger ? ModalFooterFocus.Cancel : ModalFooterFocus.Primary}
>
	{#snippet primary()}
		<Chip
			variant={danger ? 'destructive' : 'primary'}
			loading={modal.pending}
			{disabledReason}
			onclick={() => void submit()}
		>
			{options.confirmLabel}
		</Chip>
	{/snippet}
</ModalFooter>
