<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { CustomerType } from '@snapflow/api-client';
import { BILLING_PROFILE_LIMITS } from '@snapflow/schemas/billing/constants/billing-profile.constants';
import type { FullAutoFill } from 'svelte/elements';
import type { ChipRadioCard } from '#lib/components/ui/chip/chip-radio-cards.svelte';
import {
	type BillingProfileValues,
	CUSTOMER_TYPE_DESCRIPTIONS,
	CUSTOMER_TYPE_LABELS,
} from '#lib/features/billing/lib/overview/billing-profile.ts';
import type { ProfileField } from '#lib/features/billing/state/billing-profile-draft.svelte.ts';

const BillingDetailsStep = {
	Name: 'name',
	Address: 'address',
} as const;

type BillingDetailsStep =
	(typeof BillingDetailsStep)[keyof typeof BillingDetailsStep];

const STEP_TITLES = {
	[BillingDetailsStep.Name]: 'Billing details',
	[BillingDetailsStep.Address]: 'Billing address',
} as const satisfies Record<BillingDetailsStep, string>;

interface TextField {
	field: Exclude<keyof BillingProfileValues, 'country' | 'customerType'>;
	label: string;
	placeholder?: string;
	autocomplete: FullAutoFill;
	maxlength: number;
	required?: boolean;
}

const CUSTOMER_TYPE_OPTIONS: readonly ChipRadioCard<CustomerType>[] =
	Object.values(CustomerType).map((value) => ({
		value,
		title: CUSTOMER_TYPE_LABELS[value],
		meta: CUSTOMER_TYPE_DESCRIPTIONS[value],
	}));

const CONSUMER_NAME_FIELDS: readonly TextField[] = [
	{
		field: 'legalName',
		label: 'Name (optional)',
		placeholder: 'Full name',
		autocomplete: 'name',
		maxlength: BILLING_PROFILE_LIMITS.LEGAL_NAME,
	},
];

const BUSINESS_NAME_FIELDS: readonly TextField[] = [
	{
		field: 'legalName',
		label: 'Legal name',
		placeholder: 'Company name',
		autocomplete: 'organization',
		maxlength: BILLING_PROFILE_LIMITS.LEGAL_NAME,
		required: true,
	},
	{
		field: 'taxId',
		label: 'Tax ID (optional)',
		placeholder: 'VAT, GST or EIN number',
		autocomplete: 'off',
		maxlength: BILLING_PROFILE_LIMITS.TAX_ID,
	},
];

const NAME_FIELDS = {
	[CustomerType.Consumer]: CONSUMER_NAME_FIELDS,
	[CustomerType.Business]: BUSINESS_NAME_FIELDS,
} as const satisfies Record<CustomerType, readonly TextField[]>;

const ADDRESS_FIELDS: readonly TextField[] = [
	{
		field: 'addressLine1',
		label: 'Address (optional)',
		autocomplete: 'address-line1',
		maxlength: BILLING_PROFILE_LIMITS.ADDRESS_LINE,
	},
	{
		field: 'addressLine2',
		label: 'Address line 2 (optional)',
		placeholder: 'Apartment, suite or building',
		autocomplete: 'address-line2',
		maxlength: BILLING_PROFILE_LIMITS.ADDRESS_LINE,
	},
	{
		field: 'city',
		label: 'City (optional)',
		autocomplete: 'address-level2',
		maxlength: BILLING_PROFILE_LIMITS.CITY,
	},
	{
		field: 'postalCode',
		label: 'Postal code (optional)',
		autocomplete: 'postal-code',
		maxlength: BILLING_PROFILE_LIMITS.POSTAL_CODE,
	},
	{
		field: 'region',
		label: 'State or region (optional)',
		autocomplete: 'address-level1',
		maxlength: BILLING_PROFILE_LIMITS.REGION,
	},
];

const NAME_FIELD_KEYS: readonly ProfileField[] = [
	'customerType',
	...BUSINESS_NAME_FIELDS.map((row) => row.field),
];
</script>

<script lang="ts">
import type { BillingProfile } from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import { untrack } from 'svelte';
import {
	billingProfileChanged,
	billingProfileQueryOptions,
	updateBillingProfileMutationOptions,
} from '#lib/api/billing/receipts.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipDropdown from '#lib/components/ui/chip/chip-dropdown.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import ChipRadioCards from '#lib/components/ui/chip/chip-radio-cards.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { ModalSteps } from '#lib/components/ui/modal/modal-steps.svelte.ts';
import ModalViewport from '#lib/components/ui/modal/modal-viewport.svelte';
import { BillingProfileDraft } from '#lib/features/billing/state/billing-profile-draft.svelte.ts';
import { COUNTRY_OPTIONS } from '#lib/features/locations/lib/countries.ts';

interface BillingDetailsModalProps {
	profile: BillingProfile | null;
}

let { profile }: BillingDetailsModalProps = $props();

const modal = useModal();
const steps = new ModalSteps<BillingDetailsStep>(BillingDetailsStep.Name);
const fieldId = $props.id();
const save = createMutation(() => updateBillingProfileMutationOptions());
const latest = createQuery(() => billingProfileQueryOptions());
const draft = new BillingProfileDraft();
const pending = $derived(save.isPending);
const title = $derived(STEP_TITLES[steps.current]);
const nameFields = $derived(NAME_FIELDS[draft.values.customerType]);

draft.reset(untrack(() => profile));
modal.guard({ pending: () => pending, dirty: () => draft.dirty });

function back(): void {
	if (pending) return;
	steps.back();
}

function submit(): void {
	if (pending) return;
	if (steps.current === BillingDetailsStep.Name) {
		if (draft.validateFields(NAME_FIELD_KEYS)) {
			steps.go(BillingDetailsStep.Address);
		}
		return;
	}
	const body = draft.validate();
	if (!body) {
		if (!draft.validateFields(NAME_FIELD_KEYS)) steps.back();
		return;
	}
	save.mutate(body, {
		onSuccess: () => {
			draft.commit();
			modal.settle();
		},
		onError: (error) => {
			if (!billingProfileChanged(error) || latest.data === undefined) return;
			draft.adoptProfile(latest.data);
			steps.backTo(BillingDetailsStep.Name);
		},
	});
}
</script>

{#snippet textField(row: TextField)}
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
{/snippet}

{#snippet backAction()}
	<Chip variant="secondary" disabled={pending} onclick={back}>Back</Chip>
{/snippet}

<ModalHeader>{title}</ModalHeader>
<ModalBody>
	<ModalViewport key={steps.current} direction={steps.direction}>
		{#if steps.current === BillingDetailsStep.Name}
			<ChipRadioCards
				label="Who is paying?"
				options={CUSTOMER_TYPE_OPTIONS}
				disabled={pending}
				bind:value={draft.values.customerType}
			/>
			{#each nameFields as row (row.field)}
				{@render textField(row)}
			{/each}
		{:else}
			{#each ADDRESS_FIELDS as row (row.field)}
				{@render textField(row)}
			{/each}
			<ModalField
				label="Country"
				for={`${fieldId}-country`}
				required
				error={draft.errors.country}
				errorId={`${fieldId}-country-error`}
			>
				<ChipDropdown
					aria-describedby={`${fieldId}-country-error`}
					id={`${fieldId}-country`}
					fullWidth
					aria-label="Country"
					aria-invalid={draft.errors.country !== undefined}
					placeholder="Select a country"
					options={COUNTRY_OPTIONS}
					searchable
					searchPlaceholder="Search countries"
					disabled={pending}
					value={draft.values.country}
					onChange={(country: string) => {
						draft.values.country = country;
					}}
				/>
			</ModalField>
		{/if}
	</ModalViewport>
</ModalBody>
{#if steps.current === BillingDetailsStep.Name}
	<ModalFooter>
		{#snippet primary()}
			<Chip variant="primary" onclick={submit}>Continue</Chip>
		{/snippet}
	</ModalFooter>
{:else}
	<ModalFooter secondary={backAction}>
		{#snippet primary()}
			<Chip
				variant="primary"
				loading={pending}
				disabled={!draft.dirty}
				onclick={submit}
			>
				Save
			</Chip>
		{/snippet}
	</ModalFooter>
{/if}
