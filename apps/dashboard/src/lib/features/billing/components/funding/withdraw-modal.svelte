<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const NOTHING_TO_WITHDRAW = 'Nothing to withdraw.';
const REQUEST_IN_FLIGHT =
	'A withdrawal request is on its way. It shows here once Snapflow indexes the block.';
</script>

<script lang="ts">
import type { EscrowAccount } from '@snapflow/api-client';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipMoneyInput from '#lib/components/ui/chip/chip-money-input.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import ModalReviewSection from '#lib/components/ui/modal/modal-review-section.svelte';
import { ESCROW_HOLDS_NOTE } from '#lib/features/billing/lib/escrow/escrow-terms.ts';
import {
	WalletSection,
	walletSectionHref,
} from '#lib/features/billing/lib/funding/billing-wallet.ts';
import { EscrowWithdrawal } from '#lib/features/billing/state/escrow-withdrawal.svelte.ts';
import type { FundingSource } from '#lib/features/billing/state/funding-source.svelte.ts';
import WalletTrackingStatus from '#lib/features/wallet/components/wallet-tracking-status.svelte';
import { ApprovalMark } from '#lib/features/wallet/state/approval-mark.svelte.ts';
import {
	DurationStyle,
	formatDate,
	formatDateTime,
	formatDuration,
} from '#lib/utils/format.ts';
import { formatUsd, INVALID_USDC_AMOUNT_MESSAGE } from '#lib/utils/usd.ts';
import ModalIntro from '../finance/modal-intro.svelte';

interface WithdrawModalProps {
	account: () => EscrowAccount;
	source: FundingSource;
	requesting: () => boolean;
}

let { account: accountOf, source, requesting }: WithdrawModalProps = $props();

const modal = useModal();
const amountId = $props.id();
const account = $derived(accountOf());
const withdrawal = new EscrowWithdrawal(
	() => account,
	() => source
);
let amountInvalid = $state(false);
const amountError = $derived(
	amountInvalid ? INVALID_USDC_AMOUNT_MESSAGE : withdrawal.error
);
const approval = new ApprovalMark(() => source.approvals);
const pending = $derived(withdrawal.request.isPending);
const tracking = $derived(pending && approval.approved);
const locked = $derived(pending && !tracking);
const delay = $derived(
	formatDuration(account.windows.withdrawalDelaySeconds, DurationStyle.Long)
);
const blocker = $derived.by(() => {
	if (account.suspension) {
		return `Payments from the team wallet are suspended until ${formatDate(account.suspension.endsAt)}.`;
	}
	if (requesting()) return REQUEST_IN_FLIGHT;
	if (withdrawal.hasPending) {
		const remaining = account.withdrawalUnlocksInSeconds;
		const when =
			remaining === 0
				? 'It is ready to complete from Billing.'
				: `It unlocks in ${formatDuration(remaining ?? account.windows.withdrawalDelaySeconds, DurationStyle.Long)}; cancel or complete it from Billing.`;
		return `You already asked to withdraw ${formatUsd(account.pendingMicroUsd)}. ${when}`;
	}
	if (withdrawal.free === 0n) return NOTHING_TO_WITHDRAW;
	return source.canSign ? null : source.hint;
});
const needsKey = $derived(
	blocker !== null && blocker === source.hint && !source.canSign
);
const submitLabel = $derived(
	withdrawal.amount === null
		? 'Request withdrawal'
		: `Request withdrawal of ${formatUsd(withdrawal.amount.toString())}`
);

modal.guard({
	pending: () => locked,
	dirty: () => withdrawal.amount !== null && !pending,
});

function submit(): void {
	if (pending) return;
	approval.start();
	withdrawal.submit(() => modal.settle());
}
</script>

{#snippet openWalletKeys()}
	<Chip variant="secondary" href={walletSectionHref(WalletSection.Keys)}>
		Open wallet
	</Chip>
{/snippet}

{#snippet withdrawAll()}
	<Chip
		size="compact"
		class="mr-1"
		disabled={pending}
		onclick={withdrawal.withdrawAll}
	>
		Withdraw all
	</Chip>
{/snippet}

<ModalHeader>Withdraw</ModalHeader>
<ModalBody>
	{#if blocker}
		<ModalIntro description={blocker} />
	{:else}
		<ModalIntro
			description={`${formatUsd(withdrawal.free.toString())} can be withdrawn.`}
		/>
		<ModalField
			label="Amount"
			for={amountId}
			error={amountError}
			errorId={`${amountId}-error`}
		>
			<ChipMoneyInput
				aria-describedby={`${amountId}-error`}
				id={amountId}
				bind:value={withdrawal.amount}
				bind:invalid={amountInvalid}
				placeholder="0.00"
				error={amountError !== null}
				disabled={pending}
				trailing={withdrawAll}
			/>
		</ModalField>
		<ModalReviewSection title="After this">
			<KeyValueRow
				align="end"
				label="Unlocks"
				value={formatDateTime(withdrawal.unlocksAt(new Date()))}
			/>
			<KeyValueRow
				align="end"
				label="Balance"
				value={formatUsd(withdrawal.availableAfter.toString())}
			/>
			<KeyValueRow
				align="end"
				label="Lasts"
				value={withdrawal.runwayAfterSeconds === null
					? 'Nothing running'
					: formatDuration(
							Number(withdrawal.runwayAfterSeconds),
							DurationStyle.Long
						)}
			/>
		</ModalReviewSection>
		{#if tracking}
			<WalletTrackingStatus />
		{/if}
		<p class="text-(--text-subtle) text-xs">
			{`Pending charges settle for ${delay}. Then you complete the withdrawal to an address you choose, which needs a recovery owner. ${ESCROW_HOLDS_NOTE}`}
		</p>
	{/if}
</ModalBody>
{#if blocker}
	<ModalFooter
		cancelLabel="Close"
		primary={needsKey ? openWalletKeys : undefined}
	/>
{:else}
	<ModalFooter cancelLabel={tracking ? 'Close' : 'Cancel'}>
		{#snippet primary()}
			<Chip
				variant="primary"
				loading={pending}
				disabled={!withdrawal.ready}
				onclick={submit}
			>
				{submitLabel}
			</Chip>
		{/snippet}
	</ModalFooter>
{/if}
