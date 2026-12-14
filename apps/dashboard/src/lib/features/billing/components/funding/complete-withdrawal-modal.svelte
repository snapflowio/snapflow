<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { watch } from 'runed';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import ChipModal from '#lib/components/ui/chip-modal/chip-modal.svelte';
import ChipModalBody from '#lib/components/ui/chip-modal/chip-modal-body.svelte';
import ChipModalError from '#lib/components/ui/chip-modal/chip-modal-error.svelte';
import ChipModalField from '#lib/components/ui/chip-modal/chip-modal-field.svelte';
import ChipModalFooter from '#lib/components/ui/chip-modal/chip-modal-footer.svelte';
import ChipModalHeader from '#lib/components/ui/chip-modal/chip-modal-header.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import {
	WalletTab,
	walletTabHref,
} from '#lib/features/billing/lib/billing-wallet.ts';
import FullAddress from '#lib/features/wallet/components/full-address.svelte';
import WalletFeeReview from '#lib/features/wallet/components/wallet-fee-review.svelte';
import { shortAddress } from '#lib/features/wallet/lib/payment-wallet.ts';
import { TRACKING_CLOSE_HINT } from '#lib/features/wallet/lib/wallet-transaction.ts';
import type { TeamWalletState } from '#lib/features/wallet/state/team-wallet.svelte.ts';
import { UsdcSend } from '#lib/features/wallet/state/usdc-send.svelte.ts';
import { formatUsd } from '#lib/utils/usd.ts';
import ModalIntro from '../finance/modal-intro.svelte';

interface CompleteWithdrawalModalProps {
	open?: boolean;
	wallet: TeamWalletState;
	amountMicroUsd: string;
}

let {
	open = $bindable(false),
	wallet,
	amountMicroUsd,
}: CompleteWithdrawalModalProps = $props();

const recipientId = $props.id();
const send = new UsdcSend(
	() => wallet,
	() => BigInt(amountMicroUsd)
);
const amount = $derived(formatUsd(amountMicroUsd));
const reviewing = $derived(send.prepared !== null);

watch(
	() => open,
	(isOpen) => {
		if (isOpen) return;
		send.cancel();
	}
);

function close(): void {
	open = false;
}

function submit(event: SubmitEvent): void {
	event.preventDefault();
	if (reviewing) {
		send.confirm(() => {
			open = false;
		});
		return;
	}
	send.review();
}
</script>

<ChipModal
	bind:open
	srTitle="Complete withdrawal"
	hasUnsavedInput={send.recipient !== '' && !send.mutation.isPending}
	onsubmit={submit}
>
	<ChipModalHeader onClose={close}>Complete withdrawal</ChipModalHeader>
	<ChipModalBody>
		{#if !wallet.recoveryActive}
			<ModalIntro
				description={`${amount} leaves the escrow through the team wallet. Sending USDC out of the team wallet needs a recovery owner outside the team, so set one up first.`}
			/>
		{:else if reviewing && send.feeMicroUsd !== null}
			{#if send.checksummedRecipient}
				<FullAddress label="To" address={send.checksummedRecipient} />
			{/if}
			{#if send.lookalike}
				<Notice
					tone="error"
					title={`This address looks like ${shortAddress(send.lookalike)} but is different. Check every character.`}
				/>
			{/if}
			<WalletFeeReview feeMicroUsd={send.feeMicroUsd}>
				<KeyValueRow align="end" label="Withdrawal" value={amount} />
			</WalletFeeReview>
		{:else}
			<ModalIntro
				description={`${amount} moves out of the escrow, through the team wallet, to the address you choose, in one transaction.`}
			/>
			<ChipModalField label="Send to" for={recipientId}>
				<ChipInput
					id={recipientId}
					class="font-mono"
					autocomplete="off"
					spellcheck={false}
					placeholder="Wallet or exchange deposit address (0x...)"
					bind:value={send.recipient}
					error={send.recipientError !== null}
					disabled={send.pending}
				/>
			</ChipModalField>
			<ChipModalError message={send.recipientError} />
		{/if}
	</ChipModalBody>
	{#if !wallet.recoveryActive}
		<ChipModalFooter onCancel={close}>
			{#snippet primaryAction()}
				<Chip variant="primary" href={walletTabHref(WalletTab.Recovery)}>
					Set up recovery
				</Chip>
			{/snippet}
		</ChipModalFooter>
	{:else}
		<ChipModalFooter
			onCancel={reviewing ? send.cancel : close}
			cancelLabel={reviewing ? 'Back' : 'Cancel'}
			cancelDisabled={send.mutation.isPending}
		>
			{#snippet leadingContent()}
				{#if send.mutation.isPending}
					<span class="text-(--text-muted) text-xs">{TRACKING_CLOSE_HINT}</span>
				{/if}
			{/snippet}
			{#snippet primaryAction()}
				<Chip
					type="submit"
					variant="primary"
					loading={reviewing
						? send.mutation.isPending
						: send.preparation.isPending}
					disabled={reviewing ? send.mutation.isPending : !send.ready}
				>
					{reviewing ? 'Approve and send' : 'Review'}
				</Chip>
			{/snippet}
		</ChipModalFooter>
	{/if}
</ChipModal>
