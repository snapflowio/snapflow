<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { AutoSweep, VoucherDelegation } from '@snapflow/api-client';
import { SIGNER_BURST_HOURS } from '@snapflow/contracts/escrow';
import { createMutation } from '@tanstack/svelte-query';
import { watch } from 'runed';
import { getPublicConfig } from '#lib/api/public-config.ts';
import { delegatedSignerMutationOptions } from '#lib/api/settlement/escrow-writes.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import ChipInputPrefix from '#lib/components/ui/chip/chip-input-prefix.svelte';
import ChipInputSuffix from '#lib/components/ui/chip/chip-input-suffix.svelte';
import ChipModal from '#lib/components/ui/chip-modal/chip-modal.svelte';
import ChipModalBody from '#lib/components/ui/chip-modal/chip-modal-body.svelte';
import ChipModalError from '#lib/components/ui/chip-modal/chip-modal-error.svelte';
import ChipModalField from '#lib/components/ui/chip-modal/chip-modal-field.svelte';
import ChipModalFooter from '#lib/components/ui/chip-modal/chip-modal-footer.svelte';
import ChipModalHeader from '#lib/components/ui/chip-modal/chip-modal-header.svelte';
import { AUTO_SWEEP_SETUP } from '#lib/features/billing/lib/auto-sweep.ts';
import { signerHostLabel } from '#lib/features/billing/lib/escrow-terms.ts';
import { feeConsentNote } from '#lib/features/billing/lib/fee-terms.ts';
import type { FundingSource } from '#lib/features/billing/state/funding-source.svelte.ts';
import { SignerScopeDraft } from '#lib/features/billing/state/signer-scope-draft.svelte.ts';
import { DurationStyle, formatDuration } from '#lib/utils/format.ts';
import { formatHourlyPrice, formatUsd } from '#lib/utils/usd.ts';

interface DelegatedSignerModalProps {
	open?: boolean;
	delegation: VoucherDelegation;
	autoSweep: AutoSweep;
	source: FundingSource;
	replacing?: boolean;
}

let {
	open = $bindable(false),
	delegation,
	autoSweep,
	source,
	replacing = false,
}: DelegatedSignerModalProps = $props();

const title = $derived(
	replacing ? 'Turn automatic payments on again' : 'Turn on automatic payments'
);

const { platformMarkupBasisPoints } = getPublicConfig().settlement;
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

watch(
	() => open,
	(isOpen) => {
		if (isOpen) draft.reset();
	}
);

watch(
	() => source.relayingTransactionId,
	(transactionId) => {
		if (transactionId !== null && authorize.isPending) open = false;
	}
);

function close(): void {
	if (authorize.isPending) return;
	open = false;
}

function submit(event: SubmitEvent): void {
	event.preventDefault();
	const scope = draft.scope();
	if (!scope || authorize.isPending) return;
	authorize.mutate(
		{
			funder: source.funder,
			scope,
			autoSweep: autoSweep.enabled ? null : AUTO_SWEEP_SETUP,
		},
		{
			onSuccess: () => {
				open = false;
			},
		}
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

<ChipModal
	bind:open
	dismissDisabled={authorize.isPending}
	srTitle={title}
	onsubmit={submit}
>
	<ChipModalHeader onClose={close} closeDisabled={authorize.isPending}>
		{title}
	</ChipModalHeader>
	<ChipModalBody>
		<ChipModalField
			label="Hourly limit"
			for={ids.hourlyCap}
			hint={`Most Snapflow can pay your hosts per hour. Running sandboxes cost ${formatHourlyPrice(delegation.hourlySpendMicroUsd)} now; Snapflow suggests ${formatHourlyPrice(suggested.hourlyCap)}.`}
		>
			<ChipInput
				id={ids.hourlyCap}
				required
				inputmode="decimal"
				bind:value={draft.hourlyCap}
				startAdornment={dollarPrefix}
				endAdornment={hourSuffix}
			/>
		</ChipModalField>
		<ChipModalField
			label="Total limit"
			for={ids.spendCap}
			hint={`Most Snapflow can pay your hosts with this key in total; you can raise it later but never lower it. Snapflow suggests ${formatUsd(suggested.spendCap)}.`}
		>
			<ChipInput
				id={ids.spendCap}
				required
				inputmode="decimal"
				bind:value={draft.spendCap}
				startAdornment={dollarPrefix}
			/>
		</ChipModalField>
		<ChipModalField
			label="Valid for"
			for={ids.days}
			hint="Automatic payments stop after this; turn them on again before then."
		>
			<ChipInput
				id={ids.days}
				required
				inputmode="numeric"
				bind:value={draft.days}
				endAdornment={daysSuffix}
			/>
		</ChipModalField>
		<p class="text-(--text-muted) text-xs">
			{`The hourly limit starts empty, refills at this rate and holds at most ${SIGNER_BURST_HOURS} hours of it. Lowering it later takes effect after ${formatDuration(delegation.windows.signerThawSeconds, DurationStyle.Long)}. ${feeConsentNote(platformMarkupBasisPoints)} Hosts: ${signerHostLabel(draft.host)}.`}
		</p>
		{#if !autoSweep.enabled}
			<p class="text-(--text-muted) text-xs">
				The same approval lets the team wallet move USDC sent to it into your
				balance, keeping a little for its network fees.
			</p>
		{/if}
		<ChipModalError message={draft.error} />
	</ChipModalBody>
	<ChipModalFooter onCancel={close} cancelDisabled={authorize.isPending}>
		{#snippet primaryAction()}
			<Chip
				type="submit"
				variant="primary"
				loading={authorize.isPending}
				disabled={draft.error !== null}
			>
				Turn on
			</Chip>
		{/snippet}
	</ChipModalFooter>
</ChipModal>
