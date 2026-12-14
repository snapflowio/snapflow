<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ChipRadioCard } from '#lib/components/ui/chip/chip-radio-cards.svelte';

const FundingFrom = {
	Send: 'send',
	Connected: 'connected',
} as const;

type FundingFrom = (typeof FundingFrom)[keyof typeof FundingFrom];
</script>

<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import Copy from '@lucide/svelte/icons/copy';
import { watch } from 'runed';
import { userErrorMessage } from '#lib/api/errors/api-error-details.ts';
import { getPublicConfig } from '#lib/api/public-config.ts';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipMoneyInput from '#lib/components/ui/chip/chip-money-input.svelte';
import ChipRadioCards from '#lib/components/ui/chip/chip-radio-cards.svelte';
import ChipModal from '#lib/components/ui/chip-modal/chip-modal.svelte';
import ChipModalBody from '#lib/components/ui/chip-modal/chip-modal-body.svelte';
import ChipModalError from '#lib/components/ui/chip-modal/chip-modal-error.svelte';
import ChipModalField from '#lib/components/ui/chip-modal/chip-modal-field.svelte';
import ChipModalFooter from '#lib/components/ui/chip-modal/chip-modal-footer.svelte';
import ChipModalHeader from '#lib/components/ui/chip-modal/chip-modal-header.svelte';
import ChipModalReviewSection from '#lib/components/ui/chip-modal/chip-modal-review-section.svelte';
import { CopyToClipboard } from '#lib/components/ui/clipboard/copy-to-clipboard.svelte.ts';
import Notice from '#lib/components/ui/notice.svelte';
import {
	WalletTab,
	walletTabHref,
} from '#lib/features/billing/lib/billing-wallet.ts';
import {
	DEPOSIT_PRESETS_MICRO_USD,
	presetDisabledReason,
} from '#lib/features/billing/lib/escrow-amount.ts';
import { ESCROW_HOLDS_NOTE } from '#lib/features/billing/lib/escrow-terms.ts';
import type { BillingFunding } from '#lib/features/billing/state/billing-funding.svelte.ts';
import { EscrowDeposit } from '#lib/features/billing/state/escrow-deposit.svelte.ts';
import ConnectWalletMenu from '#lib/features/wallet/components/connect-wallet-menu.svelte';
import ReceiveUsdcDetails from '#lib/features/wallet/components/receive-usdc-details.svelte';
import { shortAddress } from '#lib/features/wallet/lib/payment-wallet.ts';
import { TRACKING_CLOSE_HINT } from '#lib/features/wallet/lib/wallet-transaction.ts';
import { settlementChain } from '#lib/integrations/wallet/wallet-networks.ts';
import { DurationStyle, formatDuration } from '#lib/utils/format.ts';
import { formatUsd } from '#lib/utils/usd.ts';
import ModalIntro from '../finance/modal-intro.svelte';
import DepositProgress from './deposit-progress.svelte';

interface AddFundsModalProps {
	open?: boolean;
	funding: BillingFunding;
}

let { open = $bindable(false), funding }: AddFundsModalProps = $props();

const amountId = $props.id();
const settlement = getPublicConfig().settlement;
const source = $derived(funding.source);
const networkName = $derived(settlementChain(settlement.chainId).name);
const clipboard = new CopyToClipboard();
const deposit = new EscrowDeposit({
	settlement,
	source: () => funding.source,
	account: () => funding.account.data,
	minimum: () => funding.minimumDeposit,
	limit: () => funding.depositLimit,
});
let from = $state<FundingFrom>(FundingFrom.Send);

const teamWallet = $derived(source.customer);
const sweep = $derived(funding.account.data?.autoSweep ?? null);
const pending = $derived(deposit.pending);
const tracking = $derived(deposit.progress !== null);
const failure = $derived(
	deposit.mutation.isError ? userErrorMessage(deposit.mutation.error) : null
);
const options = $derived<ChipRadioCard<FundingFrom>[]>([
	{
		value: FundingFrom.Send,
		title: `Send USDC on ${networkName}`,
		meta: 'From an exchange or any wallet',
	},
	{
		value: FundingFrom.Connected,
		title: 'Deposit from a connected wallet',
		meta: funding.connected.address
			? shortAddress(funding.connected.address)
			: 'Connect a browser wallet',
	},
]);
const arrival = $derived.by(() => {
	if (!(sweep?.enabled && sweep.terms)) {
		return 'Moving wallet USDC to your balance is off, so USDC sent here stays in the team wallet until you turn it on under Payments.';
	}
	return `It moves to your balance automatically once at least ${formatUsd(sweep.terms.minAmount)} is waiting. ${formatUsd(sweep.terms.reserve)} stays in the team wallet for its network fees.`;
});
const submitLabel = $derived(
	deposit.amount === null
		? 'Deposit'
		: `Deposit ${formatUsd(deposit.amount.toString())}`
);

watch(
	() => open,
	(isOpen) => {
		if (!isOpen) return;
		deposit.reset();
		from = funding.connected.ready ? FundingFrom.Connected : FundingFrom.Send;
	}
);

function close(): void {
	if (pending) return;
	open = false;
}

function submit(event: SubmitEvent): void {
	event.preventDefault();
	if (from === FundingFrom.Send || tracking) return;
	deposit.submit();
}
</script>

{#snippet presets()}
	<div class="grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap">
		{#each DEPOSIT_PRESETS_MICRO_USD as preset (preset)}
			<Chip
				size="compact"
				class="max-sm:w-full"
				variant="secondary"
				active={deposit.amount === preset}
				disabledReason={presetDisabledReason(
					preset,
					funding.minimumDeposit,
					deposit.limit
				)}
				onclick={() => {
					deposit.amount = preset;
				}}
			>
				{formatUsd(preset.toString())}
			</Chip>
		{/each}
		{#if deposit.roomLeft !== null}
			{@const roomLeft = deposit.roomLeft}
			<Chip
				size="compact"
				class="max-sm:w-full"
				variant="secondary"
				active={deposit.amount === roomLeft}
				onclick={() => {
					deposit.amount = roomLeft;
				}}
			>
				{`Max ${formatUsd(roomLeft.toString())}`}
			</Chip>
		{/if}
	</div>
{/snippet}

<ChipModal
	bind:open
	srTitle="Add funds"
	dismissDisabled={pending}
	hasUnsavedInput={!tracking && deposit.amount !== null}
	onsubmit={submit}
>
	<ChipModalHeader onClose={close} closeDisabled={pending}>
		Add funds
	</ChipModalHeader>
	<ChipModalBody>
		{#if tracking && deposit.progress}
			<DepositProgress
				progress={deposit.progress}
				signerLabel="the connected wallet"
				{networkName}
				transactionHash={deposit.submission?.transactionHash ?? null}
			/>
		{:else}
			<ModalIntro
				description={`Add USDC on ${networkName} to your team's balance, which pays your hosts. ${ESCROW_HOLDS_NOTE}`}
			/>
			{#if funding.depositLimit?.notice}
				<Notice
					title={funding.depositLimit.notice.title}
					description={funding.depositLimit.notice.description}
				/>
			{/if}
			<ChipModalField label="How">
				<ChipRadioCards label="Add funds by" {options} bind:value={from} />
			</ChipModalField>
			{#if from === FundingFrom.Send}
				{#if teamWallet}
					<ReceiveUsdcDetails address={teamWallet} chainId={settlement.chainId}>
						<p class="text-center text-(--text-muted) text-sm">{arrival}</p>
					</ReceiveUsdcDetails>
				{:else}
					<p class="text-(--text-muted) text-sm">{source.hint}</p>
				{/if}
			{:else}
				{#if !funding.connected.ready}
					<div class="flex justify-end">
						<ConnectWalletMenu connected={funding.connected} />
					</div>
				{/if}
				<ChipModalField label="Amount" for={amountId}>
					<ChipMoneyInput
						id={amountId}
						bind:value={deposit.amount}
						placeholder="0.00"
						error={deposit.error !== null}
						disabled={pending}
					/>
					{@render presets()}
				</ChipModalField>
				<ChipModalReviewSection title="Review">
					<KeyValueRow
						align="end"
						label="Amount"
						value={deposit.amount === null
							? null
							: formatUsd(deposit.amount.toString())}
					/>
					<KeyValueRow
						align="end"
						label="Network fee"
						value="Paid by the connected wallet"
					/>
					<KeyValueRow
						align="end"
						label="Available after"
						value={formatUsd(deposit.availableAfter.toString())}
					/>
					<KeyValueRow
						align="end"
						label="Lasts"
						value={deposit.runwayAfterSeconds === null
							? 'Nothing running'
							: formatDuration(
									Number(deposit.runwayAfterSeconds),
									DurationStyle.Long
								)}
					/>
				</ChipModalReviewSection>
				{#if deposit.payerReason && funding.connected.connected}
					<p class="text-(--text-muted) text-sm">{deposit.payerReason}</p>
				{/if}
				<ChipModalError message={deposit.error ?? failure} />
			{/if}
		{/if}
	</ChipModalBody>
	{#if tracking}
		<ChipModalFooter
			onCancel={close}
			cancelLabel="Close"
			cancelDisabled={pending}
			defaultAction="dismiss"
		>
			{#snippet leadingContent()}
				<span class="text-(--text-muted) text-xs">{TRACKING_CLOSE_HINT}</span>
			{/snippet}
		</ChipModalFooter>
	{:else if from === FundingFrom.Send}
		<ChipModalFooter
			onCancel={close}
			cancelLabel="Done"
			defaultAction="dismiss"
		>
			{#snippet primaryAction()}
				{#if teamWallet}
					<Chip
						variant="primary"
						leftIcon={clipboard.copied ? Check : Copy}
						onclick={() => void clipboard.copy(teamWallet)}
					>
						{clipboard.label('Copy address')}
					</Chip>
				{:else}
					<Chip variant="primary" href={walletTabHref(WalletTab.Overview)}>
						Open wallet
					</Chip>
				{/if}
			{/snippet}
		</ChipModalFooter>
	{:else}
		<ChipModalFooter onCancel={close} cancelDisabled={pending}>
			{#snippet primaryAction()}
				<Chip
					type="submit"
					variant="primary"
					loading={pending}
					disabled={!deposit.ready}
				>
					{submitLabel}
				</Chip>
			{/snippet}
		</ChipModalFooter>
	{/if}
</ChipModal>
