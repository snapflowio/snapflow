<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const TITLE = 'Complete withdrawal';
const REVIEW_TITLE = 'Review and approve';
</script>

<script lang="ts">
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import DeletionDestinationNotice from '#lib/features/account/components/deletion-destination-notice.svelte';
import { DeletionDestination } from '#lib/features/account/state/deletion-destination.svelte.ts';
import {
	WalletSection,
	walletSectionHref,
} from '#lib/features/billing/lib/funding/billing-wallet.ts';
import UsdcSendReview from '#lib/features/wallet/components/usdc-send-review.svelte';
import WalletTrackingStatus from '#lib/features/wallet/components/wallet-tracking-status.svelte';
import type { TeamWalletState } from '#lib/features/wallet/state/team-wallet.svelte.ts';
import { UsdcSend } from '#lib/features/wallet/state/usdc-send.svelte.ts';
import { formatUsd } from '#lib/utils/usd.ts';
import ModalIntro from '../finance/modal-intro.svelte';

interface CompleteWithdrawalModalProps {
	wallet: TeamWalletState;
	amountMicroUsd: string;
}

let { wallet, amountMicroUsd }: CompleteWithdrawalModalProps = $props();

const modal = useModal();
const recipientId = $props.id();
const send = new UsdcSend(
	() => wallet,
	() => BigInt(amountMicroUsd)
);
const destination = new DeletionDestination(send);
const amount = $derived(formatUsd(amountMicroUsd));
const reviewing = $derived(send.prepared !== null);
const title = $derived(reviewing ? REVIEW_TITLE : TITLE);
const sending = $derived(send.mutation.isPending);

modal.guard({
	pending: () => sending,
	dirty: () => destination.edited && !sending,
});

function submit(): void {
	if (reviewing) {
		send.confirm(() => modal.settle());
		return;
	}
	send.review();
}
</script>

{#snippet backAction()}
	{#if !sending}
		<Chip onclick={send.cancel}>Back</Chip>
	{/if}
{/snippet}

<ModalHeader>{title}</ModalHeader>
<ModalBody>
	{#if !wallet.recoveryActive}
		<ModalIntro
			description={`Set up a recovery owner first. ${amount} leaves through the team wallet, which needs one to send USDC out.`}
		/>
	{:else if reviewing && send.feeMicroUsd !== null}
		<UsdcSendReview
			{send}
			feeMicroUsd={send.feeMicroUsd}
			amountLabel="Withdrawal"
		/>
	{:else}
		<ModalIntro
			description={`${amount} goes to the address you choose, in one transaction.`}
		/>
		<ModalField
			label="Send to"
			for={recipientId}
			error={send.recipientError}
			errorId={`${recipientId}-error`}
		>
			<ChipInput
				aria-describedby={`${recipientId}-error`}
				id={recipientId}
				class="font-mono"
				autocomplete="off"
				spellcheck={false}
				placeholder="Wallet or exchange deposit address (0x...)"
				bind:value={send.recipient}
				error={send.recipientError !== null}
				disabled={send.pending}
			/>
		</ModalField>
	{/if}
	{#if wallet.recoveryActive}
		<DeletionDestinationNotice {destination} />
	{/if}
	{#if sending}
		<WalletTrackingStatus />
	{/if}
</ModalBody>
{#if !wallet.recoveryActive}
	<ModalFooter>
		{#snippet primary()}
			<Chip variant="primary" href={walletSectionHref(WalletSection.Recovery)}>
				Set up recovery
			</Chip>
		{/snippet}
	</ModalFooter>
{:else if reviewing}
	<ModalFooter secondary={backAction}>
		{#snippet primary()}
			<Chip variant="primary" loading={sending} onclick={submit}>
				Approve with passkey
			</Chip>
		{/snippet}
	</ModalFooter>
{:else}
	<ModalFooter>
		{#snippet primary()}
			<Chip
				variant="primary"
				loading={send.preparation.isPending}
				disabled={!send.ready}
				onclick={submit}
			>
				Review
			</Chip>
		{/snippet}
	</ModalFooter>
{/if}
