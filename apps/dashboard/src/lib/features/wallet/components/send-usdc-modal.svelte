<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const REVIEW_TITLE = 'Review and approve';
const FORM_TITLE = 'Send USDC';
const REVIEW_VIEW = 'review';
const FORM_VIEW = 'form';
const SEND_INFO =
	'Send USDC to your deposit address at an exchange that accepts USDC on this network. A transfer cannot be undone.';
</script>

<script lang="ts">
import InfoTooltip from '#lib/components/page/info-tooltip.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import ChipInputPrefix from '#lib/components/ui/chip/chip-input-prefix.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import ModalViewport from '#lib/components/ui/modal/modal-viewport.svelte';
import DeletionDestinationNotice from '#lib/features/account/components/deletion-destination-notice.svelte';
import { DeletionDestination } from '#lib/features/account/state/deletion-destination.svelte.ts';
import UsdcSendFooter from '#lib/features/wallet/components/usdc-send-footer.svelte';
import UsdcSendReview from '#lib/features/wallet/components/usdc-send-review.svelte';
import WalletTrackingStatus from '#lib/features/wallet/components/wallet-tracking-status.svelte';
import type { TeamWalletState } from '#lib/features/wallet/state/team-wallet.svelte.ts';
import { UsdcSend } from '#lib/features/wallet/state/usdc-send.svelte.ts';

interface SendUsdcModalProps {
	wallet: TeamWalletState;
	onSetUpRecovery: (() => void) | null;
}

let { wallet, onSetUpRecovery }: SendUsdcModalProps = $props();

const modal = useModal();
const fieldId = $props.id();
const ids = {
	recipient: `${fieldId}-recipient`,
	amount: `${fieldId}-amount`,
};
const send = new UsdcSend(() => wallet);
const reviewing = $derived(send.prepared !== null);
const busy = $derived(send.pending);
const destination = new DeletionDestination(send);
const dirty = $derived(destination.edited || send.amount !== '');

modal.guard({
	pending: () => send.mutation.isPending,
	dirty: () => dirty && !send.mutation.isPending,
});

function setUpRecovery(): void {
	modal.settle();
	onSetUpRecovery?.();
}

function submit(): void {
	if (reviewing) {
		send.confirm(() => modal.settle());
		return;
	}
	send.review();
}
</script>

{#snippet dollarPrefix()}
	<ChipInputPrefix>$</ChipInputPrefix>
{/snippet}

<ModalHeader>
	{reviewing ? REVIEW_TITLE : FORM_TITLE}
	{#snippet actions()}
		{#if !reviewing}
			<InfoTooltip content={SEND_INFO} />
		{/if}
	{/snippet}
</ModalHeader>
<ModalBody>
	<ModalViewport key={reviewing ? REVIEW_VIEW : FORM_VIEW}>
		{#if !wallet.recoveryActive}
			<p class="text-(--text-muted) text-sm">
				{onSetUpRecovery
					? 'Set up recovery before sending.'
					: 'Ask an owner or admin of the organization to set up recovery before sending.'}
				USDC can leave the team wallet only once a recovery owner outside the
				team can recover it.
			</p>
		{:else if reviewing && send.feeMicroUsd !== null}
			<UsdcSendReview
				{send}
				feeMicroUsd={send.feeMicroUsd}
				amountLabel="Amount"
			/>
		{:else}
			<ModalField
				label="To"
				for={ids.recipient}
				error={send.recipientError}
				errorId={`${ids.recipient}-error`}
			>
				<ChipInput
					aria-describedby={`${ids.recipient}-error`}
					id={ids.recipient}
					class="font-mono"
					autocomplete="off"
					spellcheck={false}
					placeholder="Exchange deposit address (0x...)"
					bind:value={send.recipient}
					error={send.recipientError !== null}
					disabled={busy}
				/>
			</ModalField>
			<ModalField
				label="Amount"
				for={ids.amount}
				error={send.amountError}
				errorId={`${ids.amount}-error`}
			>
				<ChipInput
					aria-describedby={`${ids.amount}-error`}
					id={ids.amount}
					inputmode="decimal"
					placeholder="0.00"
					bind:value={send.amount}
					error={send.amountError !== null}
					startAdornment={dollarPrefix}
					disabled={busy}
				/>
			</ModalField>
		{/if}
		{#if wallet.recoveryActive}
			<DeletionDestinationNotice {destination} />
		{/if}
		{#if send.mutation.isPending}
			<WalletTrackingStatus />
		{/if}
	</ModalViewport>
</ModalBody>
{#if !wallet.recoveryActive}
	{#if onSetUpRecovery}
		<ModalFooter>
			{#snippet primary()}
				<Chip variant="primary" onclick={setUpRecovery}>Set up recovery</Chip>
			{/snippet}
		</ModalFooter>
	{:else}
		<ModalFooter cancelLabel="Close" />
	{/if}
{:else}
	<UsdcSendFooter {send} onSend={submit} />
{/if}
