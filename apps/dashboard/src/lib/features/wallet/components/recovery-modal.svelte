<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import ScrollText from '@lucide/svelte/icons/scroll-text';
import Wallet from '@lucide/svelte/icons/wallet';
import { RecoveryOwnerKind } from '@snapflow/api-client';
import type { IconComponent } from '#lib/components/icons/icon-component.ts';
import type { RecoveryStep } from '#lib/features/wallet/state/recovery-setup.svelte.ts';

const KIND_ICONS = {
	[RecoveryOwnerKind.Phrase]: ScrollText,
	[RecoveryOwnerKind.Wallet]: Wallet,
} as const satisfies Record<RecoveryOwnerKind, IconComponent>;

const WORD_MISMATCH_MESSAGE = 'This does not match your phrase';

const STEP_TITLES = {
	choose: 'Set up recovery',
	phrase: 'Write down your recovery phrase',
	confirm: 'Confirm your recovery phrase',
	owner: 'Connect the recovery wallet',
	fee: 'Review and approve',
} as const satisfies Record<RecoveryStep, string>;
</script>

<script lang="ts">
import { SvelteSet } from 'svelte/reactivity';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import LabeledCheckbox from '#lib/components/ui/checkbox/labeled-checkbox.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import ModalChoice from '#lib/components/ui/modal/modal-choice.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import ModalViewport from '#lib/components/ui/modal/modal-viewport.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import ConnectWalletMenu from '#lib/features/wallet/components/connect-wallet-menu.svelte';
import WalletFeeReview from '#lib/features/wallet/components/wallet-fee-review.svelte';
import WalletTrackingStatus from '#lib/features/wallet/components/wallet-tracking-status.svelte';
import { shortAddress } from '#lib/features/wallet/lib/payment-wallet.ts';
import { RECOVERY_KINDS } from '#lib/features/wallet/lib/wallet-status.ts';
import type { ConnectedWallet } from '#lib/features/wallet/state/connected-wallet.svelte.ts';
import { RecoverySetup } from '#lib/features/wallet/state/recovery-setup.svelte.ts';
import type { TeamWalletState } from '#lib/features/wallet/state/team-wallet.svelte.ts';

interface RecoveryModalProps {
	wallet: TeamWalletState;
	connected: ConnectedWallet;
}

let { wallet, connected }: RecoveryModalProps = $props();

const modal = useModal();
const fieldId = $props.id();
const setup = new RecoverySetup(
	() => wallet,
	() => connected
);
const leftWords = new SvelteSet<number>();
const title = $derived(STEP_TITLES[setup.step]);
const pending = $derived(setup.pending);

modal.guard({
	pending: () => setup.mutation.isPending,
	dirty: () => setup.step !== 'choose',
});

function choose(kind: RecoveryOwnerKind): void {
	setup.kind = kind;
	setup.next();
}

function submit(): void {
	if (setup.step === 'choose') return;
	if (setup.step === 'fee') {
		void setup.submit(() => modal.settle());
		return;
	}
	setup.next();
}
</script>

{#snippet backAction()}
	<Chip disabled={pending} onclick={setup.back}>Back</Chip>
{/snippet}

<ModalHeader>{title}</ModalHeader>
<ModalBody>
	<ModalViewport key={setup.step}>
		{#if setup.step === 'choose'}
			<div class="flex flex-col gap-2">
				{#each Object.values(RecoveryOwnerKind) as kind (kind)}
					<ModalChoice
						icon={KIND_ICONS[kind]}
						title={RECOVERY_KINDS[kind].label}
						meta={RECOVERY_KINDS[kind].description}
						onSelect={() => choose(kind)}
					/>
				{/each}
			</div>
		{:else if setup.step === 'phrase'}
			<Notice tone="warning">
				{#snippet title()}
					Anyone with these words controls your wallet
				{/snippet}
				{#snippet info()}
					Write them down in order and keep them offline. Snapflow cannot show
					them again or recover them for you.
				{/snippet}
			</Notice>
			<ol class="grid grid-cols-2 gap-2 sm:grid-cols-3">
				{#each setup.words as word, index (index)}
					<li
						class="flex items-center gap-2 rounded-lg border border-border bg-surface-3 px-2 py-1.5 font-mono text-sm"
					>
						<span class="w-5 text-right text-(--text-muted) text-xs">
							{index + 1}
						</span>
						<span class="text-(--text-body)">{word}</span>
					</li>
				{/each}
			</ol>
			<div>
				<LabeledCheckbox bind:checked={setup.wroteDown}>
					I wrote down all {setup.words.length} words
				</LabeledCheckbox>
			</div>
		{:else if setup.step === 'confirm'}
			<p class="text-(--text-muted) text-sm">
				Enter these words from your phrase to show you have them.
			</p>
			{#each setup.confirmWords as word (word.index)}
				{const mistyped = $derived(
					Boolean(setup.confirmInputs[word.position]?.trim()) && !word.matches
				)}
				<ModalField
					label={`Word ${word.index + 1}`}
					for={`${fieldId}-word-${word.index}`}
					error={mistyped && leftWords.has(word.index)
						? WORD_MISMATCH_MESSAGE
						: null}
					errorId={`${fieldId}-word-${word.index}-error`}
				>
					<ChipInput
						id={`${fieldId}-word-${word.index}`}
						class="font-mono"
						autocomplete="off"
						autocapitalize="none"
						spellcheck={false}
						bind:value={setup.confirmInputs[word.position]}
						aria-describedby={`${fieldId}-word-${word.index}-error`}
						error={mistyped}
						onblur={() => leftWords.add(word.index)}
					/>
				</ModalField>
			{/each}
		{:else if setup.step === 'fee'}
			{#if setup.prepared}
				<WalletFeeReview feeMicroUsd={setup.prepared.transaction.feeMicroUsd}>
					<KeyValueRow
						align="end"
						label="Recovery owner"
						value={RECOVERY_KINDS[setup.prepared.owner.kind].label}
					/>
				</WalletFeeReview>
			{/if}
			{#if setup.mutation.isPending}
				<WalletTrackingStatus />
			{/if}
		{:else}
			<ModalField
				label="Wallet"
				hint="The connected wallet's address becomes the recovery owner. Keep access to it."
			>
				<div class="flex flex-wrap items-center gap-2">
					<span class="font-mono text-(--text-body) text-sm">
						{connected.address
							? shortAddress(connected.address)
							: 'No wallet connected'}
					</span>
					<ConnectWalletMenu {connected} />
				</div>
			</ModalField>
		{/if}
	</ModalViewport>
</ModalBody>
{#if setup.step === 'choose'}
	<ModalFooter />
{:else}
	<ModalFooter secondary={backAction}>
		{#snippet primary()}
			<Chip
				variant="primary"
				loading={setup.preparation.isPending || setup.mutation.isPending}
				disabled={!setup.canContinue}
				onclick={submit}
			>
				{setup.step === 'fee' ? 'Approve with passkey' : 'Continue'}
			</Chip>
		{/snippet}
	</ModalFooter>
{/if}
