<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import {
	type ForeignTaxClassification,
	TaxFormKind,
	type UsTaxClassification,
	type UsTinType,
} from '@snapflow/api-client';

const NAME_LABELS = {
	[TaxFormKind.W9]: 'Name on your income tax return',
	[TaxFormKind.W8Ben]: 'Your full name',
	[TaxFormKind.W8Bene]: 'Organization name',
} as const satisfies Record<TaxFormKind, string>;
</script>

<script lang="ts">
import { TAX_PROFILE_LIMITS } from '@snapflow/schemas/marketplace/constants/tax-profile.constants';
import LabeledCheckbox from '#lib/components/ui/checkbox/labeled-checkbox.svelte';
import ChipDropdown from '#lib/components/ui/chip/chip-dropdown.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import {
	signsForEntity,
	usesForeignTin,
	usesUsTin,
} from '#lib/features/tax/lib/tax-form.ts';
import {
	FOREIGN_COUNTRY_OPTIONS,
	FOREIGN_TAX_CLASSIFICATION_OPTIONS,
	US_TAX_CLASSIFICATION_OPTIONS,
	US_TIN_TYPE_OPTIONS,
} from '#lib/features/tax/lib/tax-profile.ts';
import type { TaxFormDraft } from '#lib/features/tax/state/tax-form-draft.svelte.ts';

interface TaxFormIdentityProps {
	draft: TaxFormDraft;
	pending: boolean;
}

let { draft, pending }: TaxFormIdentityProps = $props();

const fieldId = $props.id();
const kind = $derived(draft.values.formKind);
const entity = $derived(signsForEntity(kind));
</script>

<ModalField
	label={NAME_LABELS[kind]}
	for={`${fieldId}-name`}
	required
	error={draft.errors.legalName}
	errorId={`${fieldId}-name-error`}
>
	<ChipInput
		aria-describedby={`${fieldId}-name-error`}
		id={`${fieldId}-name`}
		class="w-full"
		bind:value={draft.values.legalName}
		autocomplete={entity ? 'organization' : 'name'}
		maxlength={TAX_PROFILE_LIMITS.NAME}
		error={draft.errors.legalName !== undefined}
		disabled={pending}
	/>
</ModalField>

{#if kind === TaxFormKind.W9}
	<ModalField
		label="Business name (optional)"
		for={`${fieldId}-business`}
		hint="Only if it differs from the name above, such as a disregarded entity."
		error={draft.errors.businessName}
		errorId={`${fieldId}-business-error`}
		hintId={`${fieldId}-business-hint`}
	>
		<ChipInput
			aria-describedby={`${fieldId}-business-error ${fieldId}-business-hint`}
			id={`${fieldId}-business`}
			class="w-full"
			bind:value={draft.values.businessName}
			autocomplete="organization"
			maxlength={TAX_PROFILE_LIMITS.NAME}
			error={draft.errors.businessName !== undefined}
			disabled={pending}
		/>
	</ModalField>
	<ModalField
		label="Federal tax classification"
		for={`${fieldId}-class`}
		required
	>
		<ChipDropdown
			id={`${fieldId}-class`}
			fullWidth
			aria-label="Federal tax classification"
			options={US_TAX_CLASSIFICATION_OPTIONS}
			disabled={pending}
			value={draft.values.usClassification}
			onChange={(value: UsTaxClassification) => {
				draft.values.usClassification = value;
			}}
		/>
	</ModalField>
{:else if kind === TaxFormKind.W8Bene}
	<ModalField label="Entity type" for={`${fieldId}-class`} required>
		<ChipDropdown
			id={`${fieldId}-class`}
			fullWidth
			aria-label="Entity type"
			options={FOREIGN_TAX_CLASSIFICATION_OPTIONS}
			disabled={pending}
			value={draft.values.entityClassification}
			onChange={(value: ForeignTaxClassification) => {
				draft.values.entityClassification = value;
			}}
		/>
	</ModalField>
{/if}

{#if kind === TaxFormKind.W8Ben}
	<ModalField
		label="Country of citizenship"
		for={`${fieldId}-citizenship`}
		required
		error={draft.errors.citizenshipCountry}
		errorId={`${fieldId}-citizenship-error`}
	>
		<ChipDropdown
			aria-describedby={`${fieldId}-citizenship-error`}
			id={`${fieldId}-citizenship`}
			fullWidth
			aria-label="Country of citizenship"
			aria-invalid={draft.errors.citizenshipCountry !== undefined}
			placeholder="Select a country"
			options={FOREIGN_COUNTRY_OPTIONS}
			searchable
			searchPlaceholder="Search countries"
			disabled={pending}
			value={draft.values.citizenshipCountry}
			onChange={(country: string) => {
				draft.values.citizenshipCountry = country;
			}}
		/>
	</ModalField>
{:else if entity}
	<ModalField
		label="Country of incorporation or organization"
		for={`${fieldId}-entity-country`}
		required
		error={draft.errors.entityCountry}
		errorId={`${fieldId}-entity-country-error`}
	>
		<ChipDropdown
			aria-describedby={`${fieldId}-entity-country-error`}
			id={`${fieldId}-entity-country`}
			fullWidth
			aria-label="Country of incorporation or organization"
			aria-invalid={draft.errors.entityCountry !== undefined}
			placeholder="Select a country"
			options={FOREIGN_COUNTRY_OPTIONS}
			searchable
			searchPlaceholder="Search countries"
			disabled={pending}
			value={draft.values.entityCountry}
			onChange={(country: string) => {
				draft.values.entityCountry = country;
			}}
		/>
	</ModalField>
{/if}

{#if usesUsTin(kind)}
	<ModalField label="US taxpayer ID type" for={`${fieldId}-tin-type`} required>
		<ChipDropdown
			id={`${fieldId}-tin-type`}
			fullWidth
			aria-label="US taxpayer ID type"
			options={US_TIN_TYPE_OPTIONS}
			disabled={pending}
			value={draft.values.tinType}
			onChange={(value: UsTinType) => {
				draft.values.tinType = value;
			}}
		/>
	</ModalField>
	<ModalField
		label="US taxpayer ID"
		for={`${fieldId}-tin`}
		required
		hint="Stored encrypted. Only the last digits are shown again."
		error={draft.errors.tin}
		errorId={`${fieldId}-tin-error`}
		hintId={`${fieldId}-tin-hint`}
	>
		<ChipInput
			aria-describedby={`${fieldId}-tin-error ${fieldId}-tin-hint`}
			id={`${fieldId}-tin`}
			class="w-full"
			bind:value={draft.values.tin}
			concealable
			valueName="tax ID"
			autocomplete="off"
			inputmode="numeric"
			spellcheck={false}
			error={draft.errors.tin !== undefined}
			disabled={pending}
		/>
	</ModalField>
{/if}

{#if usesForeignTin(kind)}
	<ModalField
		label="Foreign tax ID"
		required={!draft.values.foreignTinNotRequired}
		for={`${fieldId}-foreign-tin`}
		hint="The tax ID your country of residence issued you. Stored encrypted."
		error={draft.errors.foreignTin}
		errorId={`${fieldId}-foreign-tin-error`}
		hintId={`${fieldId}-foreign-tin-hint`}
	>
		<ChipInput
			aria-describedby={`${fieldId}-foreign-tin-error ${fieldId}-foreign-tin-hint`}
			id={`${fieldId}-foreign-tin`}
			class="w-full"
			bind:value={draft.values.foreignTin}
			concealable
			valueName="tax ID"
			autocomplete="off"
			spellcheck={false}
			maxlength={TAX_PROFILE_LIMITS.FOREIGN_TIN}
			error={draft.errors.foreignTin !== undefined}
			disabled={pending || draft.values.foreignTinNotRequired}
		/>
	</ModalField>
	<LabeledCheckbox
		bind:checked={draft.values.foreignTinNotRequired}
		disabled={pending}
	>
		My country of residence does not issue or require a tax ID
	</LabeledCheckbox>
{/if}

{#if kind === TaxFormKind.W8Ben}
	<ModalField
		label="Date of birth"
		for={`${fieldId}-birth`}
		required={draft.values.foreignTinNotRequired ||
			draft.values.foreignTin === ''}
		error={draft.errors.dateOfBirth}
		errorId={`${fieldId}-birth-error`}
	>
		<ChipInput
			aria-describedby={`${fieldId}-birth-error`}
			id={`${fieldId}-birth`}
			class="w-full"
			type="date"
			bind:value={draft.values.dateOfBirth}
			autocomplete="bday"
			error={draft.errors.dateOfBirth !== undefined}
			disabled={pending}
		/>
	</ModalField>
{/if}
