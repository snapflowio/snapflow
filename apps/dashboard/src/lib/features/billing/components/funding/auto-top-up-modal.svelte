<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { AutoTopUpField } from '#lib/features/billing/state/auto-top-up-draft.svelte.ts';
import { FundingPayer } from '#lib/features/billing/state/funding-source.svelte.ts';

const AutoTopUpStep = {
	Source: 'source',
	Settings: 'settings',
	Limits: 'limits',
} as const;

type AutoTopUpStep = (typeof AutoTopUpStep)[keyof typeof AutoTopUpStep];

const PAYER_TITLES = {
	[FundingPayer.Safe]: 'Top up from the team wallet',
	[FundingPayer.Connected]: 'Top up from a browser wallet',
} as const satisfies Record<FundingPayer, string>;

const PAYER_SOURCES = {
	[FundingPayer.Safe]: 'Team wallet',
	[FundingPayer.Connected]: 'Browser wallet',
} as const satisfies Record<FundingPayer, string>;

const STEP_TITLES = {
	[AutoTopUpStep.Source]: 'Auto top-up',
	[AutoTopUpStep.Limits]: 'Top-up limits',
} as const satisfies Record<Exclude<AutoTopUpStep, 'settings'>, string>;

const LIMIT_FIELDS: readonly AutoTopUpField[] = [
	AutoTopUpField.TimesPerDay,
	AutoTopUpField.Allowance,
];

const RELAY_INFO =
	"Snapflow's relayer keeps this from each top-up for its gas. It can only pull into your team's balance.";
const NO_GAP = 'Not set';
const RUNNING_STATUSES: ReadonlySet<AutoTopUpStatus> = new Set([
	AutoTopUpStatus.On,
	AutoTopUpStatus.Failing,
]);
const TURN_OFF_NOTE =
	'Stop it at any time with Pause under Billing, or with the link in the confirmation email. Neither needs a wallet request.';
const SAFE_ALLOWANCE_NOTE =
	'The team wallet lets the deposit router pull any amount, the same allowance that moves USDC sent to it into your balance. The router only pulls on these terms.';
</script>

<script lang="ts">
import Globe from '@lucide/svelte/icons/globe';
import Wallet from '@lucide/svelte/icons/wallet';
import { AutoTopUpStatus, type AutoTopUps } from '@snapflow/api-client';
import {
	MAX_AUTO_TOP_UPS_PER_DAY,
	MIN_AUTO_TOP_UPS_PER_DAY,
} from '@snapflow/contracts/escrow';
import { AUTO_TOP_UP_CONSENT_TEXT } from '@snapflow/schemas/billing/constants/consumer-statements.constants';
import { createMutation } from '@tanstack/svelte-query';
import { watch } from 'runed';
import { onDestroy, untrack } from 'svelte';
import { type Address, getAddress } from 'viem';
import {
	AutoTopUpNotTurnedOnError,
	setAutoTopUpMutationOptions,
	updateAutoTopUpMutationOptions,
} from '#lib/api/settlement/escrow-writes.ts';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import LabeledCheckbox from '#lib/components/ui/checkbox/labeled-checkbox.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import ChipInputPrefix from '#lib/components/ui/chip/chip-input-prefix.svelte';
import ChipInputSuffix from '#lib/components/ui/chip/chip-input-suffix.svelte';
import ChipRadioCards, {
	type ChipRadioCard,
} from '#lib/components/ui/chip/chip-radio-cards.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import ModalChoice from '#lib/components/ui/modal/modal-choice.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import ModalReviewSection from '#lib/components/ui/modal/modal-review-section.svelte';
import { ModalSteps } from '#lib/components/ui/modal/modal-steps.svelte.ts';
import ModalViewport from '#lib/components/ui/modal/modal-viewport.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import {
	autoTopUpCoverageNote,
	autoTopUpToFix,
} from '#lib/features/billing/lib/funding/auto-top-up-state.ts';
import {
	AutoTopUpDraft,
	TopUpLevel,
} from '#lib/features/billing/state/auto-top-up-draft.svelte.ts';
import type { BillingFunding } from '#lib/features/billing/state/billing-funding.svelte.ts';
import ConnectWalletMenu from '#lib/features/wallet/components/connect-wallet-menu.svelte';
import WalletTrackingStatus from '#lib/features/wallet/components/wallet-tracking-status.svelte';
import {
	sameAddress,
	shortAddress,
} from '#lib/features/wallet/lib/payment-wallet.ts';
import { ApprovalMark } from '#lib/features/wallet/state/approval-mark.svelte.ts';
import { DurationStyle, formatDuration } from '#lib/utils/format.ts';
import { formatUsd } from '#lib/utils/usd.ts';

interface AutoTopUpModalProps {
	funding: BillingFunding;
	autoTopUps: () => AutoTopUps;
}

let { funding, autoTopUps: autoTopUpsOf }: AutoTopUpModalProps = $props();

const modal = useModal();
const autoTopUps = $derived(autoTopUpsOf());
const source = $derived(funding.source);
const depositLimit = $derived(funding.depositLimit);
const target = untrack(() => funding.autoTopUpTarget);
const edited = target
	? target.autoTopUp
	: untrack(() => autoTopUpToFix(autoTopUps.items));
const chosen = edited === null;

const fieldId = $props.id();
const ids = {
	amount: `${fieldId}-amount`,
	threshold: `${fieldId}-threshold`,
	timesPerDay: `${fieldId}-times-per-day`,
	allowance: `${fieldId}-allowance`,
};
const steps = new ModalSteps<AutoTopUpStep>(
	edited ? AutoTopUpStep.Settings : AutoTopUpStep.Source
);
let payer = $state<FundingPayer>(
	edited?.payerIsTeamWallet ? FundingPayer.Safe : FundingPayer.Connected
);
const editedPayer: Address | null =
	edited && !edited.payerIsTeamWallet ? getAddress(edited.payerAddress) : null;
const payerAddress = $derived(
	source.payerAddress(payer) ??
		(payer === FundingPayer.Connected ? editedPayer : null)
);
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
	autoTopUps: () => autoTopUps,
	minimum: () => funding.minimumDeposit,
	unlimitedAllowance: () => payingFromSafe,
});
const save = createMutation(() => setAutoTopUpMutationOptions());
const update = createMutation(() => updateAutoTopUpMutationOptions());
const approval = new ApprovalMark(() => funding.source.approvals);
const unsaved = $derived(
	save.error instanceof AutoTopUpNotTurnedOnError ? save.error.settings : null
);
const pending = $derived(save.isPending || update.isPending);
const tracking = $derived(save.isPending && approval.approved);
const dismissLocked = $derived(pending && !tracking);
const locked = $derived(pending || unsaved !== null);
const coverageNote = $derived(autoTopUpCoverageNote(draft.coverage));
const needsWallet = $derived(unsaved === null && draft.changesTerms);
const payerReason = $derived(needsWallet ? source.payerReason(payer) : null);
const title = $derived(
	steps.current === AutoTopUpStep.Settings
		? PAYER_TITLES[payer]
		: STEP_TITLES[steps.current]
);
const payerDetail = $derived.by(() => {
	const address = source.payerAddress(payer) ?? editedPayer;
	return address ? shortAddress(address) : 'Not connected';
});
const levels = $derived<ChipRadioCard<TopUpLevel>[]>([
	{
		value: TopUpLevel.Automatic,
		title: 'Automatic',
		meta: `Now ${formatUsd(autoTopUps.recommendedThreshold)}, follows your usage`,
	},
	{
		value: TopUpLevel.Own,
		title: 'Own amount',
		meta: 'Stays the same when your usage changes',
	},
]);
const levelHint = $derived.by(() => {
	if (draft.belowRequired && draft.threshold !== null) {
		return `Tops up at ${formatUsd(autoTopUps.requiredThreshold)} for now, because rentals would stop before ${formatUsd(draft.threshold)}.`;
	}
	return current?.terms
		? 'Changing only this needs no wallet request.'
		: undefined;
});
const paused = $derived(
	current?.status === AutoTopUpStatus.Paused && !target?.resume
);
const submitLabel = $derived.by(() => {
	if (unsaved) return 'Try again';
	if (current?.status === AutoTopUpStatus.Paused && turningOn) return 'Resume';
	if (current?.status === AutoTopUpStatus.NotEnabled) return 'Turn on';
	if (current?.terms) return 'Save';
	return current?.previousTerms ? 'Set up again' : 'Turn on';
});
const turningOn = $derived(
	!(
		(current && RUNNING_STATUSES.has(current.status)) ||
		(paused && !draft.changesTerms)
	)
);
const errors = $derived({
	timesPerDay: draft.reveal.shown(
		AutoTopUpField.TimesPerDay,
		draft.errors.timesPerDay
	),
	allowance: draft.reveal.shown(
		AutoTopUpField.Allowance,
		draft.errors.allowance
	),
	amount: draft.reveal.shown(AutoTopUpField.Amount, draft.errors.amount),
	threshold: draft.reveal.shown(
		AutoTopUpField.Threshold,
		draft.errors.threshold
	),
});
let consented = $state(false);
const consentMissing = $derived(turningOn && unsaved === null && !consented);
const disclosure = $derived.by(() => {
	const amount = draft.amountMicroUsd
		? formatUsd(draft.amountMicroUsd)
		: 'the top-up amount';
	const level =
		draft.threshold === null
			? `${formatUsd(autoTopUps.recommendedThreshold)}, following your usage`
			: formatUsd(draft.threshold);
	return `Each top-up moves up to ${amount} in USDC from ${payerDetail} into your balance when it drops below ${level}, with ${gap} between top-ups, until you turn it off.`;
});
const gap = $derived(
	draft.minInterval === null
		? NO_GAP
		: `at least ${formatDuration(draft.minInterval, DurationStyle.Long)}`
);

modal.guard({
	pending: () => dismissLocked,
	dirty: () =>
		steps.current !== AutoTopUpStep.Source && draft.reveal.dirty && !pending,
});

onDestroy(() => {
	funding.autoTopUpTarget = null;
});

watch(
	() => payerAddress,
	() => {
		draft.reset();
		save.reset();
		update.reset();
	},
	{ lazy: true }
);

function choose(next: FundingPayer): void {
	payer = next;
	draft.reset();
	save.reset();
	update.reset();
	steps.go(AutoTopUpStep.Settings);
}

function back(): void {
	if (pending) return;
	steps.back();
}

function submit(): void {
	if (pending || steps.current === AutoTopUpStep.Source) return;
	if (steps.current === AutoTopUpStep.Limits) {
		steps.back();
		return;
	}
	const done = { onSuccess: () => modal.settle() };
	if (unsaved) {
		update.mutate(unsaved, done);
		return;
	}
	draft.reveal.attempt();
	const { errorField } = draft;
	if (errorField !== null) {
		if (LIMIT_FIELDS.includes(errorField)) steps.go(AutoTopUpStep.Limits);
		return;
	}
	if (consentMissing) return;
	const { threshold } = draft;
	const consent = turningOn ? true : undefined;
	if (!draft.changesTerms && payerAddress) {
		update.mutate({ payer: payerAddress, paused, threshold, consent }, done);
		return;
	}
	const customer = source.customer;
	const setup = customer ? draft.setup(customer) : null;
	if (!setup || payerReason) return;
	approval.start();
	save.mutate(
		{ funder: source.payerFunder(payer), setup, threshold, consent },
		done
	);
}
</script>

{#snippet dollarPrefix()}
	<ChipInputPrefix>$</ChipInputPrefix>
{/snippet}

{#snippet timesSuffix()}
	<ChipInputSuffix>times a day</ChipInputSuffix>
{/snippet}

{#snippet backAction()}
	<Chip disabled={pending} onclick={back}>Back</Chip>
{/snippet}

{#snippet limitsAction()}
	<Chip
		variant="ghost"
		disabled={locked}
		onclick={() => steps.go(AutoTopUpStep.Limits)}
	>
		Limits
	</Chip>
{/snippet}

<ModalHeader>{title}</ModalHeader>
<ModalBody>
	<ModalViewport key={steps.current} direction={steps.direction}>
		{#if steps.current === AutoTopUpStep.Source}
			<div class="flex flex-col gap-2">
				<ModalChoice
					icon={Globe}
					title={PAYER_SOURCES[FundingPayer.Connected]}
					meta={source.connected.address
						? `Pay from ${shortAddress(source.connected.address)}`
						: 'Pay from MetaMask, Rabby or another wallet'}
					onSelect={() => choose(FundingPayer.Connected)}
				/>
				<ModalChoice
					icon={Wallet}
					title={PAYER_SOURCES[FundingPayer.Safe]}
					meta="Tops up from USDC kept in the team wallet"
					disabledReason={source.payerReason(FundingPayer.Safe)}
					onSelect={() => choose(FundingPayer.Safe)}
				/>
			</div>
		{:else if steps.current === AutoTopUpStep.Limits}
			<ModalField
				label="At most"
				for={ids.timesPerDay}
				hint={`From ${MIN_AUTO_TOP_UPS_PER_DAY} to ${MAX_AUTO_TOP_UPS_PER_DAY}.`}
				error={errors.timesPerDay}
				errorId={`${ids.timesPerDay}-error`}
				hintId={`${ids.timesPerDay}-hint`}
			>
				<ChipInput
					aria-describedby={`${ids.timesPerDay}-error ${ids.timesPerDay}-hint`}
					id={ids.timesPerDay}
					error={errors.timesPerDay !== null}
					required
					inputmode="numeric"
					disabled={locked}
					bind:value={draft.timesPerDay}
					endAdornment={timesSuffix}
				/>
			</ModalField>
			{#if payingFromSafe}
				<p class="text-(--text-subtle) text-xs">{SAFE_ALLOWANCE_NOTE}</p>
			{:else}
				<ModalField
					label="USDC allowance"
					for={ids.allowance}
					hint="Total the deposit router may pull from the connected wallet."
					error={errors.allowance}
					errorId={`${ids.allowance}-error`}
					hintId={`${ids.allowance}-hint`}
				>
					<ChipInput
						aria-describedby={`${ids.allowance}-error ${ids.allowance}-hint`}
						id={ids.allowance}
						error={errors.allowance !== null}
						required
						inputmode="decimal"
						disabled={locked}
						bind:value={draft.allowance}
						startAdornment={dollarPrefix}
					/>
				</ModalField>
			{/if}
		{:else}
			{#if depositLimit?.notice}
				<Notice
					title={depositLimit.notice.title}
					description={depositLimit.notice.description}
				/>
			{/if}
			<ModalReviewSection title="From">
				<KeyValueRow
					align="end"
					label={PAYER_SOURCES[payer]}
					value={payerDetail}
				/>
			</ModalReviewSection>
			{#if payer === FundingPayer.Connected && !source.connected.ready}
				<div class="flex justify-end">
					<ConnectWalletMenu connected={source.connected} />
				</div>
			{/if}
			<ModalField
				label="Top up"
				for={ids.amount}
				hint="The relay fee comes out of each top-up."
				error={errors.amount}
				errorId={`${ids.amount}-error`}
				hintId={`${ids.amount}-hint`}
			>
				<ChipInput
					aria-describedby={`${ids.amount}-error ${ids.amount}-hint`}
					id={ids.amount}
					error={errors.amount !== null}
					required
					inputmode="decimal"
					disabled={locked}
					bind:value={draft.amount}
					startAdornment={dollarPrefix}
				/>
			</ModalField>
			<ModalField
				label="When the balance drops below"
				hint={levelHint}
				error={errors.threshold}
				errorId={`${ids.threshold}-error`}
				hintId={`${ids.threshold}-hint`}
			>
				<ChipRadioCards
					label="Balance level"
					options={levels}
					bind:value={draft.level}
					disabled={locked}
				/>
				{#if draft.level === TopUpLevel.Own}
					<ChipInput
						id={ids.threshold}
						aria-describedby={`${ids.threshold}-error ${ids.threshold}-hint`}
						error={errors.threshold !== null}
						aria-label="Top up when the balance drops below"
						required
						inputmode="decimal"
						disabled={locked}
						bind:value={draft.ownThreshold}
						startAdornment={dollarPrefix}
					/>
				{/if}
			</ModalField>
			{#if coverageNote}
				<Notice tone="warning" title={coverageNote}>
					{#snippet action()}
						<Chip disabled={locked} onclick={draft.useSuggested}>
							Use suggested
						</Chip>
					{/snippet}
				</Notice>
			{/if}
			<ModalReviewSection title="Terms">
				<KeyValueRow
					align="end"
					label="Relay fee"
					info={RELAY_INFO}
					value={`up to ${formatUsd(draft.maxRelayFee)} per top-up`}
				/>
				<KeyValueRow align="end" label="Gap between top-ups" value={gap} />
			</ModalReviewSection>
			{#if turningOn}
				<ModalReviewSection title="What you agree to">
					<p class="text-(--text-secondary) text-sm">{disclosure}</p>
					<p class="text-(--text-muted) text-sm">{TURN_OFF_NOTE}</p>
				</ModalReviewSection>
				<LabeledCheckbox bind:checked={consented} disabled={locked}>
					{AUTO_TOP_UP_CONSENT_TEXT}
				</LabeledCheckbox>
			{/if}
			{#if payerReason && (source.connected.connected || payingFromSafe)}
				<p class="text-(--text-muted) text-sm">{payerReason}</p>
			{/if}
			{#if tracking}
				<WalletTrackingStatus />
			{/if}
		{/if}
	</ModalViewport>
</ModalBody>
{#if steps.current === AutoTopUpStep.Source}
	<ModalFooter />
{:else if steps.current === AutoTopUpStep.Limits}
	<ModalFooter cancel={false}>
		{#snippet primary()}
			<Chip variant="primary" onclick={submit}>Done</Chip>
		{/snippet}
	</ModalFooter>
{:else}
	<ModalFooter
		cancelLabel={tracking ? 'Close' : 'Cancel'}
		secondary={chosen && !tracking ? backAction : undefined}
		leading={limitsAction}
	>
		{#snippet primary()}
			<Chip
				variant="primary"
				loading={pending}
				disabled={(unsaved === null && payerReason !== null) || consentMissing}
				onclick={submit}
			>
				{submitLabel}
			</Chip>
		{/snippet}
	</ModalFooter>
{/if}
