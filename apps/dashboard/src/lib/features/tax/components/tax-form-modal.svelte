<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { TaxFormKind } from '@snapflow/api-client';
import type { ChipRadioCard } from '#lib/components/ui/chip/chip-radio-cards.svelte';
import {
	TAX_FORM_ADDRESS_FIELDS,
	TAX_FORM_SIGNATURE_FIELDS,
	type TaxFormField,
	taxFormIdentityFields,
} from '#lib/features/tax/lib/tax-form.ts';
import {
	TAX_FORM_KIND_DESCRIPTIONS,
	TAX_FORM_KIND_LABELS,
} from '#lib/features/tax/lib/tax-profile.ts';

const TaxFormStep = {
	Form: 'form',
	Identity: 'identity',
	Address: 'address',
	Signature: 'signature',
} as const;

type TaxFormStep = (typeof TaxFormStep)[keyof typeof TaxFormStep];

const NEXT_STEP = {
	[TaxFormStep.Form]: TaxFormStep.Identity,
	[TaxFormStep.Identity]: TaxFormStep.Address,
	[TaxFormStep.Address]: TaxFormStep.Signature,
	[TaxFormStep.Signature]: null,
} as const satisfies Record<TaxFormStep, TaxFormStep | null>;

const STEP_TITLES = {
	[TaxFormStep.Form]: 'Which form fits you?',
	[TaxFormStep.Identity]: 'Who earns the income',
	[TaxFormStep.Address]: 'Permanent address',
	[TaxFormStep.Signature]: 'Certify and sign',
} as const satisfies Record<TaxFormStep, string>;

function stepFields(
	step: TaxFormStep,
	kind: TaxFormKind
): readonly TaxFormField[] {
	switch (step) {
		case TaxFormStep.Form:
			return ['formKind'];
		case TaxFormStep.Identity:
			return taxFormIdentityFields(kind);
		case TaxFormStep.Address:
			return TAX_FORM_ADDRESS_FIELDS;
		case TaxFormStep.Signature:
			return TAX_FORM_SIGNATURE_FIELDS;
	}
}

const FIELD_STEPS = [
	TaxFormStep.Identity,
	TaxFormStep.Address,
	TaxFormStep.Signature,
] as const satisfies readonly TaxFormStep[];

function stepHolding(
	fields: readonly TaxFormField[],
	kind: TaxFormKind
): TaxFormStep | undefined {
	return FIELD_STEPS.find((step) =>
		stepFields(step, kind).some((field) => fields.includes(field))
	);
}

const FORM_OPTIONS: readonly ChipRadioCard<TaxFormKind>[] = Object.values(
	TaxFormKind
).map((value) => ({
	value,
	title: TAX_FORM_KIND_LABELS[value],
	meta: TAX_FORM_KIND_DESCRIPTIONS[value],
}));
</script>

<script lang="ts">
import type { HostTaxProfile } from '@snapflow/api-client';
import { createMutation } from '@tanstack/svelte-query';
import { untrack } from 'svelte';
import { submitHostTaxProfileMutationOptions } from '#lib/api/host-tax-profile.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipRadioCards from '#lib/components/ui/chip/chip-radio-cards.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { ModalSteps } from '#lib/components/ui/modal/modal-steps.svelte.ts';
import ModalViewport from '#lib/components/ui/modal/modal-viewport.svelte';
import { TaxFormDraft } from '#lib/features/tax/state/tax-form-draft.svelte.ts';
import TaxFormAddress from './tax-form-address.svelte';
import TaxFormIdentity from './tax-form-identity.svelte';
import TaxFormSignature from './tax-form-signature.svelte';

interface TaxFormModalProps {
	profile: HostTaxProfile;
}

let { profile }: TaxFormModalProps = $props();

const modal = useModal();
const steps = new ModalSteps<TaxFormStep>(TaxFormStep.Form);
const submit = createMutation(() => submitHostTaxProfileMutationOptions());
const draft = new TaxFormDraft(untrack(() => profile));
const pending = $derived(submit.isPending);
const definition = $derived(
	profile.forms.find((form) => form.kind === draft.values.formKind)
);
const next = $derived(NEXT_STEP[steps.current]);

modal.guard({ pending: () => pending, dirty: () => draft.dirty });

function back(): void {
	if (pending) return;
	steps.back();
}

function proceed(): void {
	if (pending) return;
	if (!draft.validateFields(stepFields(steps.current, draft.values.formKind))) {
		return;
	}
	if (next) {
		steps.go(next);
		return;
	}
	const body = draft.validate();
	if (!body) return;
	submit.mutate(body, {
		onSuccess: () => modal.settle(),
		onError: (error) => {
			const step = stepHolding(
				draft.rejectSubmission(error),
				draft.values.formKind
			);
			if (step) steps.backTo(step);
		},
	});
}
</script>

{#snippet backAction()}
	<Chip variant="secondary" disabled={pending} onclick={back}>Back</Chip>
{/snippet}

<ModalHeader>{STEP_TITLES[steps.current]}</ModalHeader>
<ModalBody>
	<ModalViewport key={steps.current} direction={steps.direction}>
		{#if steps.current === TaxFormStep.Form}
			<p class="text-(--text-secondary) text-sm">
				US tax rules need this form before Snapflow can pay out more than the
				yearly reporting threshold. Snapflow files an information return only
				when the law requires one.
			</p>
			<ChipRadioCards
				label="Form"
				options={FORM_OPTIONS}
				disabled={pending}
				bind:value={draft.formKind, draft.chooseForm}
			/>
		{:else if steps.current === TaxFormStep.Identity}
			<TaxFormIdentity {draft} {pending} />
		{:else if steps.current === TaxFormStep.Address}
			<TaxFormAddress {draft} {pending} />
		{:else if definition}
			<TaxFormSignature {draft} {profile} {definition} {pending} />
		{/if}
	</ModalViewport>
</ModalBody>
<ModalFooter secondary={steps.canGoBack ? backAction : undefined}>
	{#snippet primary()}
		<Chip variant="primary" loading={pending} onclick={proceed}>
			{next ? 'Continue' : 'Sign form'}
		</Chip>
	{/snippet}
</ModalFooter>
