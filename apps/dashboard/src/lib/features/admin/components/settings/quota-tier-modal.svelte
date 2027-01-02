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

const QuotaTierStep = {
	Requirements: 'requirements',
	Limits: 'limits',
} as const;

type QuotaTierStep = (typeof QuotaTierStep)[keyof typeof QuotaTierStep];

const STEP_TITLES = {
	[QuotaTierStep.Requirements]: 'Requirements',
	[QuotaTierStep.Limits]: 'Limits',
} as const satisfies Record<QuotaTierStep, string>;

interface QuotaTierModalProps {
	tier: QuotaTier;
	onSave: (tier: QuotaTier) => Promise<unknown>;
}
</script>

<script lang="ts">
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import ChipInputSuffix from '#lib/components/ui/chip/chip-input-suffix.svelte';
import Label from '#lib/components/ui/label.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { ModalSteps } from '#lib/components/ui/modal/modal-steps.svelte.ts';
import ModalViewport from '#lib/components/ui/modal/modal-viewport.svelte';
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

let { tier, onSave }: QuotaTierModalProps = $props();

const modal = useModal();
const id = $props.id();
const draft = new QuotaTierDraft(() => tier);
const steps = new ModalSteps<QuotaTierStep>(QuotaTierStep.Requirements);
const title = $derived(
	`${tierLabel(tier.tier)} · ${STEP_TITLES[steps.current]}`
);
const requirementsValid = $derived(
	QUOTA_TIER_DEPOSIT_FIELDS.every(
		(field) => quotaTierInputError(draft.deposits[field.name]) === null
	)
);

modal.guard({ dirty: () => draft.dirty });

function next(): void {
	if (requirementsValid) steps.go(QuotaTierStep.Limits);
}

async function submit(): Promise<void> {
	const edited = draft.tier;
	if (edited === null) return;
	const saved = await modal.run(async () => {
		await onSave(edited);
		return true;
	}, null);
	if (saved) modal.settle();
}
</script>

{#snippet backAction()}
	<Chip variant="secondary" disabled={modal.pending} onclick={steps.back}
		>Back</Chip
	>
{/snippet}

<ModalHeader back={steps.canGoBack ? steps.back : undefined}
	>{title}</ModalHeader
>
<ModalBody>
	<ModalViewport key={steps.current} direction={steps.direction}>
		{#if steps.current === QuotaTierStep.Requirements}
			<div class="flex items-center justify-between gap-4">
				<Label for={`${id}-verified-email`}>Owner has a verified email</Label>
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
		{:else}
			{#each QUOTA_TIER_LIMIT_FIELDS as field (field.name)}
				{@render quantityInput(
					`${id}-${field.name}`,
					field.label,
					field.unit,
					() => draft.limits[field.name],
					(value) => {
						draft.limits[field.name] = value;
					}
				)}
			{/each}
		{/if}
	</ModalViewport>
</ModalBody>
{#if steps.current === QuotaTierStep.Requirements}
	<ModalFooter>
		{#snippet primary()}
			<Chip variant="primary" disabled={!requirementsValid} onclick={next}>
				Next
			</Chip>
		{/snippet}
	</ModalFooter>
{:else}
	<ModalFooter secondary={backAction}>
		{#snippet primary()}
			<Chip
				variant="primary"
				loading={modal.pending}
				disabled={draft.tier === null}
				onclick={() => void submit()}
			>
				Save
			</Chip>
		{/snippet}
	</ModalFooter>
{/if}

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
	<ModalField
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
	</ModalField>
{/snippet}
