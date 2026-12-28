<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type {
	EscrowSignerGrant,
	VoucherDelegation,
} from '@snapflow/api-client';
import { SIGNER_BURST_HOURS } from '@snapflow/contracts/escrow';
import { createMutation } from '@tanstack/svelte-query';
import { getAddress } from 'viem';
import {
	lowerSignerLimitMutationOptions,
	raiseSignerLimitMutationOptions,
} from '#lib/api/settlement/escrow-writes.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import ChipInputPrefix from '#lib/components/ui/chip/chip-input-prefix.svelte';
import ChipInputSuffix from '#lib/components/ui/chip/chip-input-suffix.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { signerSpentLabel } from '#lib/features/billing/lib/signer/signer-budget.ts';
import type { FundingSource } from '#lib/features/billing/state/funding-source.svelte.ts';
import {
	SignerLimitChange,
	SignerLimitDraft,
} from '#lib/features/billing/state/signer-limit-draft.svelte.ts';
import WalletTrackingStatus from '#lib/features/wallet/components/wallet-tracking-status.svelte';
import { ApprovalMark } from '#lib/features/wallet/state/approval-mark.svelte.ts';
import {
	DurationStyle,
	formatDate,
	formatDuration,
} from '#lib/utils/format.ts';
import { formatHourlyPrice } from '#lib/utils/usd.ts';

const SUBMIT_LABELS = {
	[SignerLimitChange.Raise]: 'Raise',
	[SignerLimitChange.Extend]: 'Extend',
	[SignerLimitChange.Lower]: 'Schedule lower limit',
} as const satisfies Record<SignerLimitChange, string>;

interface AutomaticPaymentsLimitsProps {
	grant: EscrowSignerGrant;
	delegation: VoucherDelegation;
	source: FundingSource;
}

let { grant, delegation, source }: AutomaticPaymentsLimitsProps = $props();

const modal = useModal();
const fieldId = $props.id();
const ids = {
	hourlyCap: `${fieldId}-hourly-cap`,
	spendCap: `${fieldId}-spend-cap`,
	days: `${fieldId}-days`,
};
const draft = new SignerLimitDraft(
	() => grant,
	() => delegation
);
const raise = createMutation(() => raiseSignerLimitMutationOptions());
const lower = createMutation(() => lowerSignerLimitMutationOptions());
const pending = $derived(raise.isPending || lower.isPending);
const approval = new ApprovalMark(() => source.approvals);
const tracking = $derived(pending && approval.approved);
const locked = $derived(pending && !tracking);
const changeNote = $derived.by(() => {
	switch (draft.change) {
		case SignerLimitChange.Raise:
			return grant.pendingHourlyCap
				? 'Higher limits apply as soon as the transaction lands and cancel the scheduled lowering.'
				: 'Higher limits apply as soon as the transaction lands.';
		case SignerLimitChange.Extend:
			return grant.pendingHourlyCap
				? `Automatic payments keep running until the new date. Extending cancels the scheduled lowering, so the hourly limit stays ${formatHourlyPrice(grant.hourlyCap)}.`
				: 'Automatic payments keep running until the new date. Both limits stay as they are.';
		case SignerLimitChange.Lower:
			return `A lower hourly limit takes effect after ${formatDuration(delegation.windows.signerThawSeconds, DurationStyle.Long)}, so payments already signed can still settle.`;
		default:
			return null;
	}
});

const errors = $derived({
	hourlyCap: draft.reveal.shown('hourlyCap', draft.errors.hourlyCap),
	spendCap: draft.reveal.shown('spendCap', draft.errors.spendCap),
	days: draft.reveal.shown('days', draft.errors.days),
});

modal.guard({
	pending: () => locked,
	dirty: () => draft.reveal.dirty && !pending,
});

function submit(): void {
	const hourlyCap = draft.nextHourlyCap;
	const spendCap = draft.nextSpendCap;
	const expiry = draft.nextExpiry;
	if (
		draft.change === null ||
		hourlyCap === null ||
		spendCap === null ||
		expiry === null ||
		pending
	) {
		return;
	}
	const signer = getAddress(grant.signerAddress);
	approval.start();
	const done = { onSuccess: () => modal.settle() };
	if (draft.change === SignerLimitChange.Lower) {
		lower.mutate({ funder: source.funder, signer, hourlyCap }, done);
	} else {
		raise.mutate(
			{
				funder: source.funder,
				signer,
				raise: { hourlyCap, spendCap, expiry },
			},
			done
		);
	}
}
</script>

{#snippet dollarPrefix()}
	<ChipInputPrefix>$</ChipInputPrefix>
{/snippet}

{#snippet hourSuffix()}
	<ChipInputSuffix>/h</ChipInputSuffix>
{/snippet}

{#snippet daysSuffix()}
	<ChipInputSuffix>days</ChipInputSuffix>
{/snippet}

<ModalHeader>Automatic payments</ModalHeader>
<ModalBody>
	<ModalField
		label="Hourly limit"
		for={ids.hourlyCap}
		hint={`Now ${formatHourlyPrice(grant.hourlyCap)}. Running sandboxes and services cost ${formatHourlyPrice(delegation.hourlySpendMicroUsd)}.`}
		error={errors.hourlyCap}
		errorId={`${ids.hourlyCap}-error`}
		hintId={`${ids.hourlyCap}-hint`}
	>
		<ChipInput
			aria-describedby={`${ids.hourlyCap}-error ${ids.hourlyCap}-hint`}
			id={ids.hourlyCap}
			error={errors.hourlyCap !== null}
			required
			inputmode="decimal"
			disabled={pending}
			bind:value={draft.hourlyCap}
			startAdornment={dollarPrefix}
			endAdornment={hourSuffix}
		/>
	</ModalField>
	<ModalField
		label="Total limit"
		for={ids.spendCap}
		hint={`${signerSpentLabel(grant)}. It can only go up.`}
		error={errors.spendCap}
		errorId={`${ids.spendCap}-error`}
		hintId={`${ids.spendCap}-hint`}
	>
		<ChipInput
			aria-describedby={`${ids.spendCap}-error ${ids.spendCap}-hint`}
			id={ids.spendCap}
			error={errors.spendCap !== null}
			required
			inputmode="decimal"
			disabled={pending}
			bind:value={draft.spendCap}
			startAdornment={dollarPrefix}
		/>
	</ModalField>
	<ModalField
		label="Valid for"
		for={ids.days}
		hint={`From today. They expire on ${formatDate(grant.expiresAt)} now and can only be extended.`}
		error={errors.days}
		errorId={`${ids.days}-error`}
		hintId={`${ids.days}-hint`}
	>
		<ChipInput
			aria-describedby={`${ids.days}-error ${ids.days}-hint`}
			id={ids.days}
			error={errors.days !== null}
			required
			inputmode="numeric"
			disabled={pending}
			bind:value={draft.days}
			endAdornment={daysSuffix}
		/>
	</ModalField>
	{#if tracking}
		<WalletTrackingStatus />
	{/if}
	<p class="text-(--text-subtle) text-xs">
		{changeNote ??
			`The hourly limit refills at this rate and holds at most ${SIGNER_BURST_HOURS} hours of it.`}
	</p>
</ModalBody>
<ModalFooter cancelLabel={tracking ? 'Close' : 'Cancel'}>
	{#snippet primary()}
		<Chip
			variant="primary"
			loading={pending}
			disabled={draft.change === null}
			onclick={submit}
		>
			{SUBMIT_LABELS[draft.change ?? SignerLimitChange.Raise]}
		</Chip>
	{/snippet}
</ModalFooter>
