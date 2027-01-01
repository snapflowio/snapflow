<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { AdminSettlementMargin } from '@snapflow/api-client';

const DESCRIPTION =
	'Moves your fees from the payouts contract to the treasury Safe. Money owed to hosts, VAT, refunds and prepaid balances stays in the contract.';
const CONNECT_OWNER = 'Connect a wallet that owns the treasury Safe.';
const NOT_AN_OWNER =
	'This wallet does not own the treasury Safe. Connect one of its owners.';
const SIGNERS_UNREAD = 'Could not read the owners of the treasury Safe';
const MORE_SIGNERS_TITLE = 'This Safe needs more than one signature';
const MORE_SIGNERS_DESCRIPTION =
	'Download the Safe file, open it in the Safe Transaction Builder and have the other owners sign it.';

interface WithdrawMarginModalProps {
	margin: () => AdminSettlementMargin;
}
</script>

<script lang="ts">
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipMoneyInput from '#lib/components/ui/chip/chip-money-input.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import { MarginWithdrawal } from '#lib/features/admin/state/margin-withdrawal.svelte.ts';
import ConnectWalletMenu from '#lib/features/wallet/components/connect-wallet-menu.svelte';
import FullAddress from '#lib/features/wallet/components/full-address.svelte';
import { formatMicroUsd, INVALID_USDC_AMOUNT_MESSAGE } from '#lib/utils/usd.ts';
import FileArrowDown from '~icons/keyline-icons/file-arrow-down-two-tone';

let { margin }: WithdrawMarginModalProps = $props();

const modal = useModal();
const amountId = $props.id();
const amountErrorId = `${amountId}-error`;
const amountHintId = `${amountId}-hint`;
const withdrawal = new MarginWithdrawal(() => margin());
let amountInvalid = $state(false);
const amountError = $derived(
	amountInvalid ? INVALID_USDC_AMOUNT_MESSAGE : withdrawal.amountError
);
const notOwner = $derived(
	withdrawal.connected.connected &&
		withdrawal.signers.isSuccess &&
		!withdrawal.isOwner
);

modal.guard({ pending: () => withdrawal.pending });
</script>

{#snippet withdrawAll()}
	<Chip
		size="compact"
		class="mr-1"
		aria-label="Max amount"
		disabled={withdrawal.pending}
		onclick={withdrawal.withdrawAll}
	>
		Max
	</Chip>
{/snippet}

<ModalHeader>Withdraw fees</ModalHeader>
<ModalBody>
	<p class="wrap-break-word text-(--text-muted) text-sm">{DESCRIPTION}</p>
	<ModalField
		label="Amount"
		for={amountId}
		error={amountError}
		errorId={amountErrorId}
		hintId={amountHintId}
		hint={`Up to ${formatMicroUsd(withdrawal.maximum.toString())} can be withdrawn now.`}
	>
		<ChipMoneyInput
			id={amountId}
			bind:value={withdrawal.amount}
			bind:invalid={amountInvalid}
			placeholder="0.00"
			error={amountError !== null}
			aria-describedby={amountError ? amountErrorId : amountHintId}
			disabled={withdrawal.pending}
			trailing={withdrawAll}
		/>
	</ModalField>
	<FullAddress label="To the treasury Safe" address={withdrawal.treasury} />
	{#if withdrawal.signers.isError}
		<Notice tone="error" title={SIGNERS_UNREAD} />
		<Chip
			class="self-start"
			disabled={withdrawal.signers.isFetching}
			onclick={() => void withdrawal.signers.refetch()}
		>
			Retry
		</Chip>
	{:else if withdrawal.needsMoreSigners}
		<Notice
			tone="warning"
			title={MORE_SIGNERS_TITLE}
			description={MORE_SIGNERS_DESCRIPTION}
		/>
	{:else}
		{#if withdrawal.connected.address}
			<FullAddress
				label={withdrawal.connected.connectorName ?? 'Signing wallet'}
				address={withdrawal.connected.address}
			/>
		{/if}
		<div class="flex flex-wrap items-center justify-between gap-3">
			<span
				role={notOwner ? 'alert' : undefined}
				class={notOwner
					? 'text-(--text-error) text-xs'
					: 'text-(--text-muted) text-xs'}
			>
				{#if notOwner}
					{NOT_AN_OWNER}
				{:else if !withdrawal.connected.connected}
					{CONNECT_OWNER}
				{/if}
			</span>
			<div class="flex items-center gap-2">
				<ConnectWalletMenu connected={withdrawal.connected} />
			</div>
		</div>
	{/if}
</ModalBody>
<ModalFooter>
	{#snippet primary()}
		{#if withdrawal.needsMoreSigners}
			<Chip
				variant="primary"
				leftIcon={FileArrowDown}
				loading={withdrawal.pending}
				disabled={!withdrawal.amountReady}
				onclick={withdrawal.download}
			>
				Download Safe file
			</Chip>
		{:else}
			<Chip
				variant="primary"
				loading={withdrawal.pending}
				disabled={!withdrawal.ready}
				onclick={() => withdrawal.submit(() => modal.settle())}
			>
				Withdraw
			</Chip>
		{/if}
	{/snippet}
</ModalFooter>
