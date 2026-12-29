<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const INTRO =
	'Snapflow charges your balance only for what you run, at the listed prices. It can never take more than your balance or go above these limits.';
const AUTO_SWEEP_NOTE =
	'This also moves USDC sent to your team wallet into your balance, except a little kept for network fees.';
</script>

<script lang="ts">
import type { AutoSweep, VoucherDelegation } from '@snapflow/api-client';
import {
	SIGNER_BURST_HOURS,
	type SignerScope,
} from '@snapflow/contracts/escrow';
import { createMutation } from '@tanstack/svelte-query';
import { delegatedSignerMutationOptions } from '#lib/api/settlement/escrow-writes.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import ChipInputPrefix from '#lib/components/ui/chip/chip-input-prefix.svelte';
import ChipInputSuffix from '#lib/components/ui/chip/chip-input-suffix.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { AUTO_SWEEP_SETUP } from '#lib/features/billing/lib/funding/auto-sweep.ts';
import { ConsumerDeclaration } from '#lib/features/billing/state/consumer-declaration.svelte.ts';
import type { FundingSource } from '#lib/features/billing/state/funding-source.svelte.ts';
import { SignerScopeDraft } from '#lib/features/billing/state/signer-scope-draft.svelte.ts';
import WalletTrackingStatus from '#lib/features/wallet/components/wallet-tracking-status.svelte';
import { ApprovalMark } from '#lib/features/wallet/state/approval-mark.svelte.ts';
import { DurationStyle, formatDuration } from '#lib/utils/format.ts';
import { formatHourlyPrice, formatUsd } from '#lib/utils/usd.ts';
import ConsumerOrderTerms from './consumer-order-terms.svelte';

interface AutomaticPaymentsAuthorizeProps {
	delegation: VoucherDelegation;
	autoSweep: AutoSweep;
	source: FundingSource;
	replacing: boolean;
}

let {
	delegation,
	autoSweep,
	source,
	replacing,
}: AutomaticPaymentsAuthorizeProps = $props();

const modal = useModal();
const title = $derived(replacing ? 'Allow spending again' : 'Allow spending');

const fieldId = $props.id();
const ids = {
	hourlyCap: `${fieldId}-hourly-cap`,
	spendCap: `${fieldId}-spend-cap`,
	days: `${fieldId}-days`,
};
const suggested = $derived(delegation.suggestedSignerScope);
const draft = new SignerScopeDraft(
	() => suggested,
	() => delegation.chainNowSeconds
);
const authorize = createMutation(() => delegatedSignerMutationOptions());
const declaration = new ConsumerDeclaration();
const approval = new ApprovalMark(() => source.approvals);
const pending = $derived(authorize.isPending);
const tracking = $derived(pending && approval.approved);
const locked = $derived(pending && !tracking);
const finePrint = $derived(
	`Unused hourly limit carries over for up to ${SIGNER_BURST_HOURS} hours. Lowering it or turning this off takes ${formatDuration(delegation.windows.signerThawSeconds, DurationStyle.Long)}.${autoSweep.enabled ? '' : ` ${AUTO_SWEEP_NOTE}`}`
);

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
	draft.reveal.attempt();
	const scope = draft.scope();
	if (!(scope && declaration.ready) || pending) return;
	declaration.request(() => allow(scope));
}

function allow(scope: SignerScope): void {
	approval.start();
	authorize.mutate(
		{
			funder: source.funder,
			scope,
			autoSweep: autoSweep.enabled ? null : AUTO_SWEEP_SETUP,
		},
		{ onSuccess: () => modal.settle() }
	);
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

<ModalHeader>{title}</ModalHeader>
<ModalBody>
	<p class="text-(--text-muted) text-sm">{INTRO}</p>
	<ModalField
		label="Hourly limit"
		for={ids.hourlyCap}
		hint={`You use ${formatHourlyPrice(delegation.hourlySpendMicroUsd)} now. We suggest ${formatHourlyPrice(suggested.hourlyCap)}.`}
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
		hint={`You can raise it later, but not lower it. We suggest ${formatUsd(suggested.spendCap)}.`}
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
		hint="Extend it before then to keep your work running."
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
	{#if declaration.needsImmediatePerformance}
		<ConsumerOrderTerms
			bind:requested={declaration.requested}
			needsRequest
			disabled={pending || declaration.requesting}
		/>
	{/if}
	{#if tracking}
		<WalletTrackingStatus />
	{/if}
	<p class="text-(--text-subtle) text-xs">{finePrint}</p>
</ModalBody>
<ModalFooter cancelLabel={tracking ? 'Close' : 'Cancel'}>
	{#snippet primary()}
		<Chip
			variant="primary"
			loading={pending || declaration.requesting}
			disabled={!(declaration.loaded && declaration.ready)}
			onclick={submit}
			>Allow spending</Chip
		>
	{/snippet}
</ModalFooter>
