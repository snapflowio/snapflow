<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const RELAY_INFO =
	"Snapflow's relayer keeps this from each top-up for its gas. It can only pull into your team's balance.";
const WALLET_FAILED =
	'The wallet request did not go through, so nothing changed on chain.';
const NO_GAP = '—';
const SAFE_ALLOWANCE_NOTE =
	'The team wallet lets the deposit router pull any amount, the same allowance that moves USDC sent to it into your balance. The router only pulls on these terms.';
</script>

<script lang="ts">
import type { AutoTopUps } from '@snapflow/api-client';
import {
	MAX_AUTO_TOP_UPS_PER_DAY,
	MIN_AUTO_TOP_UPS_PER_DAY,
} from '@snapflow/contracts/escrow';
import { createMutation } from '@tanstack/svelte-query';
import { watch } from 'runed';
import { setAutoTopUpMutationOptions } from '#lib/api/settlement/escrow-writes.ts';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import ChipInputPrefix from '#lib/components/ui/chip/chip-input-prefix.svelte';
import ChipInputSuffix from '#lib/components/ui/chip/chip-input-suffix.svelte';
import ChipRadioCards, {
	type ChipRadioCard,
} from '#lib/components/ui/chip/chip-radio-cards.svelte';
import ChipModal from '#lib/components/ui/chip-modal/chip-modal.svelte';
import ChipModalBody from '#lib/components/ui/chip-modal/chip-modal-body.svelte';
import ChipModalError from '#lib/components/ui/chip-modal/chip-modal-error.svelte';
import ChipModalField from '#lib/components/ui/chip-modal/chip-modal-field.svelte';
import ChipModalFooter from '#lib/components/ui/chip-modal/chip-modal-footer.svelte';
import ChipModalHeader from '#lib/components/ui/chip-modal/chip-modal-header.svelte';
import ChipModalReviewSection from '#lib/components/ui/chip-modal/chip-modal-review-section.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import type { DepositLimit } from '#lib/features/billing/lib/deposit-limit.ts';
import { AutoTopUpDraft } from '#lib/features/billing/state/auto-top-up-draft.svelte.ts';
import {
	FUNDING_PAYER_LABELS,
	FundingPayer,
	type FundingSource,
} from '#lib/features/billing/state/funding-source.svelte.ts';
import ConnectWalletMenu from '#lib/features/wallet/components/connect-wallet-menu.svelte';
import {
	sameAddress,
	shortAddress,
} from '#lib/features/wallet/lib/payment-wallet.ts';
import { DurationStyle, formatDuration } from '#lib/utils/format.ts';
import { formatUsd } from '#lib/utils/usd.ts';

interface AutoTopUpModalProps {
	open?: boolean;
	payer?: FundingPayer;
	autoTopUps: AutoTopUps;
	minimumDeposit: bigint | null;
	depositLimit: DepositLimit | null;
	source: FundingSource;
}

let {
	open = $bindable(false),
	payer = $bindable(FundingPayer.Connected),
	autoTopUps,
	minimumDeposit,
	depositLimit,
	source,
}: AutoTopUpModalProps = $props();

const fieldId = $props.id();
const ids = {
	amount: `${fieldId}-amount`,
	threshold: `${fieldId}-threshold`,
	timesPerDay: `${fieldId}-times-per-day`,
	allowance: `${fieldId}-allowance`,
};
const payerAddress = $derived(source.payerAddress(payer));
const current = $derived(
	payerAddress
		? (autoTopUps.items.find((item) =>
				sameAddress(item.payerAddress, payerAddress)
			) ?? null)
		: null
);
const payingFromSafe = $derived(payer === FundingPayer.Safe);
const draft = new AutoTopUpDraft({
	current: () => current,
	defaults: () => autoTopUps.defaultTerms,
	minimum: () => minimumDeposit,
	unlimitedAllowance: () => payingFromSafe,
});
const save = createMutation(() => setAutoTopUpMutationOptions());
const payerReason = $derived(source.payerReason(payer));
const options = $derived<ChipRadioCard<FundingPayer>[]>([
	{
		value: FundingPayer.Connected,
		title: FUNDING_PAYER_LABELS[FundingPayer.Connected],
		meta: source.connected.address
			? shortAddress(source.connected.address)
			: 'Connect a browser wallet',
	},
	{
		value: FundingPayer.Safe,
		title: FUNDING_PAYER_LABELS[FundingPayer.Safe],
		meta: 'Tops up from USDC kept in the team wallet',
		disabledReason: source.payerReason(FundingPayer.Safe) ?? undefined,
	},
]);

const submitLabel = $derived.by(() => {
	if (save.isError) return 'Try again';
	if (current?.terms) return 'Save';
	return current?.previousTerms ? 'Set up again' : 'Turn on';
});
const gap = $derived(
	draft.minInterval === null
		? NO_GAP
		: `at least ${formatDuration(draft.minInterval, DurationStyle.Long)}`
);

watch(
	() => [open, payer, payerAddress] as const,
	([isOpen]) => {
		if (!isOpen) return;
		draft.reset();
		save.reset();
	}
);

function close(): void {
	if (save.isPending) return;
	open = false;
}

function submit(event: SubmitEvent): void {
	event.preventDefault();
	const customer = source.customer;
	const setup = customer ? draft.setup(customer) : null;
	if (!setup || payerReason || save.isPending) return;
	save.mutate(
		{ funder: source.payerFunder(payer), setup },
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

{#snippet timesSuffix()}
	<ChipInputSuffix>times a day</ChipInputSuffix>
{/snippet}

<ChipModal
	bind:open
	dismissDisabled={save.isPending}
	srTitle="Auto top-up"
	onsubmit={submit}
>
	<ChipModalHeader onClose={close} closeDisabled={save.isPending}>
		Auto top-up
	</ChipModalHeader>
	<ChipModalBody>
		{#if depositLimit?.notice}
			<Notice
				title={depositLimit.notice.title}
				description={depositLimit.notice.description}
			/>
		{/if}
		<ChipModalField label="Pay from">
			<ChipRadioCards
				label="Pay top-ups from"
				{options}
				bind:value={payer}
				disabled={save.isPending}
			/>
		</ChipModalField>
		{#if payer === FundingPayer.Connected && !source.connected.ready}
			<div class="flex justify-end">
				<ConnectWalletMenu connected={source.connected} />
			</div>
		{/if}
		<ChipModalField
			label="Top up"
			for={ids.amount}
			hint="Pulled from the paying wallet each time; the relay fee comes out of it."
		>
			<ChipInput
				id={ids.amount}
				required
				inputmode="decimal"
				bind:value={draft.amount}
				startAdornment={dollarPrefix}
			/>
		</ChipModalField>
		<ChipModalField
			label="When the balance drops below"
			for={ids.threshold}
			hint="Your balance, including any requested withdrawal."
		>
			<ChipInput
				id={ids.threshold}
				required
				inputmode="decimal"
				bind:value={draft.threshold}
				startAdornment={dollarPrefix}
			/>
		</ChipModalField>
		<ChipModalField
			label="At most"
			for={ids.timesPerDay}
			hint={`From ${MIN_AUTO_TOP_UPS_PER_DAY} to ${MAX_AUTO_TOP_UPS_PER_DAY}. The deposit router enforces the gap between top-ups on chain.`}
		>
			<ChipInput
				id={ids.timesPerDay}
				required
				inputmode="numeric"
				bind:value={draft.timesPerDay}
				endAdornment={timesSuffix}
			/>
		</ChipModalField>
		{#if payingFromSafe}
			<p class="text-(--text-muted) text-xs">{SAFE_ALLOWANCE_NOTE}</p>
		{:else}
			<ChipModalField
				label="USDC allowance"
				for={ids.allowance}
				hint="Total the deposit router may pull from the connected wallet. One wallet request approves it and saves these terms."
			>
				<ChipInput
					id={ids.allowance}
					required
					inputmode="decimal"
					bind:value={draft.allowance}
					startAdornment={dollarPrefix}
				/>
			</ChipModalField>
		{/if}
		<ChipModalReviewSection title="Terms">
			<KeyValueRow
				align="end"
				label="Relay fee"
				info={RELAY_INFO}
				value={`up to ${formatUsd(draft.maxRelayFee)} per top-up`}
			/>
			<KeyValueRow align="end" label="Gap between top-ups" value={gap} />
		</ChipModalReviewSection>
		<ChipModalError
			message={draft.error ??
				(source.connected.connected || payingFromSafe ? payerReason : null) ??
				(save.isError ? WALLET_FAILED : null)}
		/>
	</ChipModalBody>
	<ChipModalFooter onCancel={close} cancelDisabled={save.isPending}>
		{#snippet primaryAction()}
			<Chip
				type="submit"
				variant="primary"
				loading={save.isPending}
				disabled={draft.error !== null || payerReason !== null}
			>
				{submitLabel}
			</Chip>
		{/snippet}
	</ChipModalFooter>
</ChipModal>
