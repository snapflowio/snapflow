<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { QuotaTier } from '@snapflow/api-client';

interface QuotaTierModalProps {
	tier: QuotaTier;
	onSave: (tier: QuotaTier) => void;
	open?: boolean;
	pending: boolean;
}
</script>

<script lang="ts">
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import ChipInputSuffix from '#lib/components/ui/chip/chip-input-suffix.svelte';
import ChipModal from '#lib/components/ui/chip-modal/chip-modal.svelte';
import ChipModalBody from '#lib/components/ui/chip-modal/chip-modal-body.svelte';
import ChipModalField from '#lib/components/ui/chip-modal/chip-modal-field.svelte';
import ChipModalFooter from '#lib/components/ui/chip-modal/chip-modal-footer.svelte';
import ChipModalHeader from '#lib/components/ui/chip-modal/chip-modal-header.svelte';
import Label from '#lib/components/ui/label.svelte';
import Switch from '#lib/components/ui/switch.svelte';
import {
	QUOTA_TIER_DEPOSIT_FIELDS,
	QUOTA_TIER_LIMIT_FIELDS,
} from '#lib/features/admin/lib/settings/quota-tier-fields.ts';
import {
	QuotaTierDraft,
	quotaTierInputError,
} from '#lib/features/admin/state/quota-tier-draft.svelte.ts';
import { tierLabel } from '#lib/features/organizations/lib/quota-tiers.ts';
import { sandboxClassLabel } from '#lib/features/sandboxes/lib/sandbox-state.ts';

let {
	tier,
	onSave,
	open = $bindable(false),
	pending,
}: QuotaTierModalProps = $props();

const id = $props.id();
const draft = new QuotaTierDraft(() => tier);
const title = $derived(tierLabel(tier.tier));
const disabled = $derived(draft.tier === null || pending);

function close() {
	open = false;
}

function submit() {
	if (draft.tier && !pending) onSave(draft.tier);
}
</script>

<ChipModal
	bind:open
	onsubmit={submit}
	srTitle={title}
	variant="sheet"
	dismissDisabled={pending}
>
	<ChipModalHeader onClose={close} closeDisabled={pending}>
		{title}
	</ChipModalHeader>
	<ChipModalBody>
		<div class="flex items-center justify-between gap-4">
			<div class="flex min-w-0 flex-col gap-1">
				<Label for={`${id}-verified-email`}>Verified email</Label>
				<p class="text-(--text-muted) text-sm">
					An owner of the organization must have a verified email address.
				</p>
			</div>
			<Switch
				id={`${id}-verified-email`}
				bind:checked={draft.requiresVerifiedEmail}
			/>
		</div>
		{#each QUOTA_TIER_DEPOSIT_FIELDS as field (field.name)}
			{@render quantityInput(
				`${id}-${field.name}`,
				field.label,
				field.unit,
				() => draft.deposits[field.name],
				(value) => {
					draft.deposits[field.name] = value;
				}
			)}
		{/each}
		{#each draft.classLimits as classLimit (classLimit.sandboxClass)}
			<section class="flex flex-col gap-y-4">
				<h3 class="font-medium text-(--text-primary) text-sm">
					{sandboxClassLabel(classLimit.sandboxClass)}
				</h3>
				{#each QUOTA_TIER_LIMIT_FIELDS as field (field.name)}
					{@render quantityInput(
						`${id}-${classLimit.sandboxClass}-${field.name}`,
						field.label,
						field.unit,
						() => classLimit.inputs[field.name],
						(value) => {
							classLimit.inputs[field.name] = value;
						}
					)}
				{/each}
			</section>
		{/each}
	</ChipModalBody>
	<ChipModalFooter onCancel={close} cancelDisabled={pending}>
		{#snippet primaryAction(initialFocus)}
			<Chip
				loading={pending}
				type="submit"
				variant="primary"
				{disabled}
				{@attach initialFocus}
			>
				Save
			</Chip>
		{/snippet}
	</ChipModalFooter>
</ChipModal>

{#snippet quantityInput(
	inputId: string,
	label: string,
	unit: string,
	read: () => string | undefined,
	write: (value: string) => void
)}
	{const inputError = $derived(quotaTierInputError(read()))}
	{#snippet unitSuffix()}
		<ChipInputSuffix>{unit}</ChipInputSuffix>
	{/snippet}
	<ChipModalField
		{label}
		for={inputId}
		error={inputError}
		errorId={`${inputId}-error`}
	>
		<ChipInput
			id={inputId}
			inputmode="numeric"
			value={read() ?? ''}
			oninput={(event) => write(event.currentTarget.value)}
			error={inputError !== null}
			aria-invalid={inputError !== null || undefined}
			aria-describedby={inputError ? `${inputId}-error` : undefined}
			endAdornment={unitSuffix}
		/>
	</ChipModalField>
{/snippet}
