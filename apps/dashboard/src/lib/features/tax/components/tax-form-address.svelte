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
	TAX_PROFILE_LIMITS,
	US_STATE_CODES,
} from '@snapflow/schemas/marketplace/constants/tax-profile.constants';
import type { FullAutoFill } from 'svelte/elements';
import type { TaxFormField } from '#lib/features/tax/lib/tax-form.ts';

interface TextField {
	field: Extract<TaxFormField, 'addressLine1' | 'addressLine2' | 'city'>;
	label: string;
	placeholder?: string;
	autocomplete: FullAutoFill;
	maxlength: number;
	required?: boolean;
}

const STREET_FIELDS: readonly TextField[] = [
	{
		field: 'addressLine1',
		label: 'Address',
		autocomplete: 'address-line1',
		maxlength: TAX_PROFILE_LIMITS.ADDRESS_LINE,
		required: true,
	},
	{
		field: 'addressLine2',
		label: 'Address line 2 (optional)',
		placeholder: 'Apartment, suite or building',
		autocomplete: 'address-line2',
		maxlength: TAX_PROFILE_LIMITS.ADDRESS_LINE,
	},
	{
		field: 'city',
		label: 'City',
		autocomplete: 'address-level2',
		maxlength: TAX_PROFILE_LIMITS.CITY,
		required: true,
	},
];

const US_STATE_OPTIONS = US_STATE_CODES.map((code) => ({
	value: code,
	label: code,
}));

const NO_REGION = '';
</script>

<script lang="ts">
import { TaxFormKind } from '@snapflow/api-client';
import ChipDropdown from '#lib/components/ui/chip/chip-dropdown.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import { COUNTRY_OPTIONS } from '#lib/features/locations/lib/countries.ts';
import { hasUsAddress } from '#lib/features/tax/lib/tax-form.ts';
import { FOREIGN_COUNTRY_OPTIONS } from '#lib/features/tax/lib/tax-profile.ts';
import type { TaxFormDraft } from '#lib/features/tax/state/tax-form-draft.svelte.ts';

interface TaxFormAddressProps {
	draft: TaxFormDraft;
	pending: boolean;
}

let { draft, pending }: TaxFormAddressProps = $props();

const fieldId = $props.id();
const kind = $derived(draft.values.formKind);
const usAddress = $derived(hasUsAddress(draft.values));
const countryLabel = $derived(
	kind === TaxFormKind.W9 ? 'Country' : 'Country of residence'
);
const postalLabel = $derived(usAddress ? 'ZIP code' : 'Postal code (optional)');

function chooseCountry(country: string): void {
	const wasUsAddress = usAddress;
	draft.values.country = country;
	if (hasUsAddress(draft.values) !== wasUsAddress) {
		draft.values.region = NO_REGION;
	}
}
</script>

<ModalField
	label={countryLabel}
	for={`${fieldId}-country`}
	required
	error={draft.errors.country}
	errorId={`${fieldId}-country-error`}
>
	<ChipDropdown
		aria-describedby={`${fieldId}-country-error`}
		id={`${fieldId}-country`}
		fullWidth
		aria-label={countryLabel}
		aria-invalid={draft.errors.country !== undefined}
		placeholder="Select a country"
		options={kind === TaxFormKind.W9
			? COUNTRY_OPTIONS
			: FOREIGN_COUNTRY_OPTIONS}
		searchable
		searchPlaceholder="Search countries"
		disabled={pending}
		value={draft.values.country}
		onChange={chooseCountry}
	/>
</ModalField>

{#each STREET_FIELDS as row (row.field)}
	{const id = $derived(`${fieldId}-${row.field}`)}
	<ModalField
		label={row.label}
		for={id}
		required={row.required}
		error={draft.errors[row.field]}
		errorId={`${id}-error`}
	>
		<ChipInput
			aria-describedby={`${id}-error`}
			{id}
			class="w-full"
			bind:value={draft.values[row.field]}
			placeholder={row.placeholder}
			autocomplete={row.autocomplete}
			maxlength={row.maxlength}
			error={draft.errors[row.field] !== undefined}
			disabled={pending}
		/>
	</ModalField>
{/each}

{#if usAddress}
	<ModalField
		label="State or territory"
		for={`${fieldId}-region`}
		required
		error={draft.errors.region}
		errorId={`${fieldId}-region-error`}
	>
		<ChipDropdown
			aria-describedby={`${fieldId}-region-error`}
			id={`${fieldId}-region`}
			fullWidth
			aria-label="State or territory"
			aria-invalid={draft.errors.region !== undefined}
			placeholder="Select a state or territory"
			options={US_STATE_OPTIONS}
			searchable
			searchPlaceholder="Search by postal code"
			disabled={pending}
			value={draft.values.region}
			onChange={(region: string) => {
				draft.values.region = region;
			}}
		/>
	</ModalField>
{:else}
	<ModalField
		label="State or region (optional)"
		for={`${fieldId}-region`}
		error={draft.errors.region}
		errorId={`${fieldId}-region-error`}
	>
		<ChipInput
			aria-describedby={`${fieldId}-region-error`}
			id={`${fieldId}-region`}
			class="w-full"
			bind:value={draft.values.region}
			autocomplete="address-level1"
			maxlength={TAX_PROFILE_LIMITS.REGION}
			error={draft.errors.region !== undefined}
			disabled={pending}
		/>
	</ModalField>
{/if}

<ModalField
	label={postalLabel}
	for={`${fieldId}-postalCode`}
	required={usAddress}
	error={draft.errors.postalCode}
	errorId={`${fieldId}-postalCode-error`}
>
	<ChipInput
		aria-describedby={`${fieldId}-postalCode-error`}
		id={`${fieldId}-postalCode`}
		class="w-full"
		bind:value={draft.values.postalCode}
		autocomplete="postal-code"
		maxlength={TAX_PROFILE_LIMITS.POSTAL_CODE}
		error={draft.errors.postalCode !== undefined}
		disabled={pending}
	/>
</ModalField>
