<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { PaymentWallet } from '@snapflow/api-client';

const PayoutWalletStep = {
	Choose: 'choose',
	Review: 'review',
} as const;

type PayoutWalletStep =
	(typeof PayoutWalletStep)[keyof typeof PayoutWalletStep];

const STEP_ORDER = [
	PayoutWalletStep.Choose,
	PayoutWalletStep.Review,
] as const satisfies readonly PayoutWalletStep[];

const REVIEW_FACTS = [
	'Each machine schedules the change on-chain. It takes effect once the waiting period ends, and until then only the current payout wallet can cancel it.',
	'Payouts, including earnings not paid out yet, go to the new wallet once the change takes effect.',
	'Listings keep taking rentals once the new wallet is screened.',
] as const;
const EXCHANGE_WARNING =
	'Use a wallet you control. An exchange deposit address cannot cancel a payout change, so it could not stop one you did not make.';
const LINK_FAILED = 'Could not change the payout wallet';
const SWITCH_FAILED = 'Could not switch the network';

interface ChangePayoutWalletModalProps {
	current: () => PaymentWallet | undefined;
	onUnlink?: () => Promise<boolean>;
}
</script>

<script lang="ts">
import Chip from '#lib/components/ui/chip/chip.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { ModalSteps } from '#lib/components/ui/modal/modal-steps.svelte.ts';
import ModalViewport from '#lib/components/ui/modal/modal-viewport.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import { PayoutWalletChange } from '#lib/features/earnings/state/payout-wallet-change.svelte.ts';
import ConnectWalletMenu from '#lib/features/wallet/components/connect-wallet-menu.svelte';
import FullAddress from '#lib/features/wallet/components/full-address.svelte';
import { shortAddress } from '#lib/features/wallet/lib/payment-wallet.ts';

let { current: currentOf, onUnlink }: ChangePayoutWalletModalProps = $props();

const modal = useModal();
const steps = new ModalSteps<PayoutWalletStep>(PayoutWalletStep.Choose);
const change = new PayoutWalletChange(() => currentOf());
const current = $derived(currentOf());
const title = $derived(current ? 'Change payout wallet' : 'Set payout wallet');
const stepCaption = $derived(
	`${STEP_ORDER.indexOf(steps.current) + 1} of ${STEP_ORDER.length}`
);

async function unlink(): Promise<void> {
	if (modal.pending || !onUnlink) return;
	if (await onUnlink()) modal.settle();
}

function review(): void {
	if (change.canContinue) steps.go(PayoutWalletStep.Review);
}

async function confirmChange(): Promise<void> {
	let linked = false;
	await modal.run(async () => {
		await change.confirm();
		linked = true;
	}, LINK_FAILED);
	if (linked) modal.settle();
}

function switchNetwork(): void {
	void modal.run(change.connected.switchNetwork, SWITCH_FAILED);
}
</script>

{#snippet unlinkAction()}
	<Chip
		variant="ghost"
		class="text-(--text-error)"
		disabled={modal.pending}
		onclick={() => void unlink()}
	>
		Unlink wallet
	</Chip>
{/snippet}

{#snippet backAction()}
	<Chip variant="secondary" disabled={modal.pending} onclick={steps.back}
		>Back</Chip
	>
{/snippet}

<ModalHeader step={stepCaption}>{title}</ModalHeader>
<ModalBody>
	<ModalViewport key={steps.current} direction={steps.direction}>
		{#if steps.current === PayoutWalletStep.Choose}
			{#if current}
				<FullAddress label="Current" address={current.address} />
			{/if}
			<div class="flex flex-col gap-2">
				{#if change.candidate}
					<FullAddress
						label={change.connected.connectorName ?? 'New'}
						address={change.candidate}
					/>
				{/if}
				{#if !change.connected.connected}
					<div class="flex items-center justify-between gap-3">
						<span class="text-(--text-muted) text-xs">
							Connect the wallet you want to be paid in.
						</span>
						<ConnectWalletMenu connected={change.connected} />
					</div>
				{:else if change.wrongChain}
					<div class="flex items-center justify-between gap-3">
						<span role="alert" class="text-(--text-error) text-xs">
							{`Switch to ${change.connected.networkName} first`}
						</span>
						<Chip size="compact" onclick={switchNetwork}>Switch network</Chip>
					</div>
				{:else if change.chooseError && change.candidate}
					<span role="alert" class="text-(--text-error) text-xs">
						{change.chooseError}
					</span>
				{/if}
			</div>
		{:else if change.candidate}
			<div class="flex flex-col gap-4">
				{#if current}
					<FullAddress label="From" address={current.address} />
				{/if}
				<FullAddress label="To" address={change.candidate} />
			</div>
			{#if change.lookalike}
				<Notice
					tone="error"
					title={`This address looks like ${shortAddress(change.lookalike)} but is different. Check every character.`}
				/>
			{/if}
			<Notice tone="warning" title={EXCHANGE_WARNING} />
			<ul class="flex flex-col gap-1">
				{#each REVIEW_FACTS as fact (fact)}
					<li class="text-(--text-subtle) text-xs">{fact}</li>
				{/each}
			</ul>
		{/if}
	</ModalViewport>
</ModalBody>
{#if steps.current === PayoutWalletStep.Choose}
	<ModalFooter leading={current && onUnlink ? unlinkAction : undefined}>
		{#snippet primary()}
			<Chip variant="primary" disabled={!change.canContinue} onclick={review}>
				Continue
			</Chip>
		{/snippet}
	</ModalFooter>
{:else}
	<ModalFooter secondary={backAction}>
		{#snippet primary()}
			<Chip
				variant="primary"
				loading={modal.pending}
				onclick={() => void confirmChange()}
			>
				{title}
			</Chip>
		{/snippet}
	</ModalFooter>
{/if}
