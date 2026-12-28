<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import {
	type HostTaxProfile,
	type TaxFormDefinition,
	TaxFormKind,
} from '@snapflow/api-client';
import { TAX_PROFILE_LIMITS } from '@snapflow/schemas/marketplace/constants/tax-profile.constants';
import LabeledCheckbox from '#lib/components/ui/checkbox/labeled-checkbox.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import { signsForEntity } from '#lib/features/tax/lib/tax-form.ts';
import type { TaxFormDraft } from '#lib/features/tax/state/tax-form-draft.svelte.ts';

interface TaxFormSignatureProps {
	draft: TaxFormDraft;
	profile: HostTaxProfile;
	definition: TaxFormDefinition;
	pending: boolean;
}

let { draft, profile, definition, pending }: TaxFormSignatureProps = $props();

const fieldId = $props.id();
const entity = $derived(signsForEntity(draft.values.formKind));
</script>

{#if definition.kind === TaxFormKind.W9}
	<Notice tone="warning" title={profile.backupWithholdingNote} />
{/if}

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<section
	tabindex={0}
	aria-label={`${definition.title} certification`}
	class="flex max-h-64 flex-col gap-2 overflow-y-auto rounded-md border border-border p-3 text-(--text-secondary) text-sm outline-none focus-visible:focus-ring"
>
	<p class="font-medium text-(--text-primary)">
		{definition.title}
		({definition.revision})
	</p>
	{#each definition.certification as paragraph, index (index)}
		<p>{paragraph}</p>
	{/each}
</section>

<ModalField
	flush
	error={draft.errors.perjuryCertified}
	errorId={`${fieldId}-perjury-error`}
>
	<LabeledCheckbox
		bind:checked={draft.values.perjuryCertified}
		required
		error={Boolean(draft.errors.perjuryCertified)}
		errorId={`${fieldId}-perjury-error`}
		disabled={pending}
	>
		Under penalties of perjury, I certify the statements above
	</LabeledCheckbox>
</ModalField>

{#if definition.capacityStatement}
	<ModalField
		flush
		error={draft.errors.capacityCertified}
		errorId={`${fieldId}-capacity-error`}
	>
		<LabeledCheckbox
			bind:checked={draft.values.capacityCertified}
			required
			error={Boolean(draft.errors.capacityCertified)}
			errorId={`${fieldId}-capacity-error`}
			disabled={pending}
		>
			{definition.capacityStatement}
		</LabeledCheckbox>
	</ModalField>
{/if}

<ModalField
	label="Signature"
	for={`${fieldId}-signer`}
	required
	hint="Type your full name. It counts as your signature on this form."
	error={draft.errors.signerName}
	errorId={`${fieldId}-signer-error`}
	hintId={`${fieldId}-signer-hint`}
>
	<ChipInput
		aria-describedby={`${fieldId}-signer-error ${fieldId}-signer-hint`}
		id={`${fieldId}-signer`}
		class="w-full"
		bind:value={draft.values.signerName}
		autocomplete="name"
		maxlength={TAX_PROFILE_LIMITS.NAME}
		error={draft.errors.signerName !== undefined}
		disabled={pending}
	/>
</ModalField>

{#if entity || definition.kind === TaxFormKind.W9}
	<ModalField
		label="Signing as (optional)"
		for={`${fieldId}-capacity`}
		hint="Your role, such as director, when you sign for a company or other entity."
		error={draft.errors.signerCapacity}
		errorId={`${fieldId}-capacity-error`}
		hintId={`${fieldId}-capacity-hint`}
	>
		<ChipInput
			aria-describedby={`${fieldId}-capacity-error ${fieldId}-capacity-hint`}
			id={`${fieldId}-capacity`}
			class="w-full"
			bind:value={draft.values.signerCapacity}
			autocomplete="organization-title"
			maxlength={TAX_PROFILE_LIMITS.SIGNER_CAPACITY}
			error={draft.errors.signerCapacity !== undefined}
			disabled={pending}
		/>
	</ModalField>
{/if}

<LabeledCheckbox
	bind:checked={draft.values.electronicDeliveryConsent}
	disabled={pending}
	description={profile.electronicDeliveryDisclosure.slice(1).join(' ')}
>
	{profile.electronicDeliveryDisclosure[0]}
</LabeledCheckbox>
