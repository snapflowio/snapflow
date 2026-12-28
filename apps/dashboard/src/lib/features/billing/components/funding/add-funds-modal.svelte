<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { CustomerType } from '@snapflow/api-client';
import type { ChipRadioCard } from '#lib/components/ui/chip/chip-radio-cards.svelte';
import {
	CUSTOMER_TYPE_DESCRIPTIONS,
	CUSTOMER_TYPE_LABELS,
} from '#lib/features/billing/lib/overview/billing-profile.ts';
import { FundingPayer } from '#lib/features/billing/state/funding-source.svelte.ts';

const AddFundsStep = {
	Method: 'method',
	Amount: 'amount',
	Transfer: 'transfer',
} as const;

type AddFundsStep = (typeof AddFundsStep)[keyof typeof AddFundsStep];

const PAYER_TITLES = {
	[FundingPayer.Safe]: 'Move from the team wallet',
	[FundingPayer.Connected]: 'Pay from a browser wallet',
} as const satisfies Record<FundingPayer, string>;

const PAYER_SOURCES = {
	[FundingPayer.Safe]: 'Team wallet',
	[FundingPayer.Connected]: 'Browser wallet',
} as const satisfies Record<FundingPayer, string>;

const NETWORK_FEE_LABELS = {
	[FundingPayer.Safe]: 'Paid in USDC by the team wallet',
	[FundingPayer.Connected]: 'Paid in ETH by your wallet',
} as const satisfies Record<FundingPayer, string>;

const SIGNER_LABELS = {
	[FundingPayer.Safe]: 'your passkey',
	[FundingPayer.Connected]: 'the connected wallet',
} as const satisfies Record<FundingPayer, string>;

const TRACKING_VIEW = 'tracking';
const PAYER_VIEW = 'payer';
const REQUEST_VIEW = 'request';
const PRESETS_LABEL = 'Suggested amounts';

const PAYER_STEP_TITLE = 'Who is paying?';

const PAYER_STEP_DESCRIPTION =
	'Consumer law and VAT depend on who pays. Add an address and tax ID later under Billing details.';

const PAY_NOW_LABEL = 'Pay now';

const CUSTOMER_TYPE_OPTIONS: readonly ChipRadioCard<CustomerType>[] =
	Object.values(CustomerType).map((value) => ({
		value,
		title: CUSTOMER_TYPE_LABELS[value],
		meta: CUSTOMER_TYPE_DESCRIPTIONS[value],
	}));

const STEP_TITLES = {
	[AddFundsStep.Method]: 'Add funds',
	[AddFundsStep.Transfer]: 'Transfer USDC',
} as const satisfies Record<Exclude<AddFundsStep, 'amount'>, string>;
</script>

<script lang="ts">
import ArrowDownToLine from '@lucide/svelte/icons/arrow-down-to-line';
import Check from '@lucide/svelte/icons/check';
import Copy from '@lucide/svelte/icons/copy';
import Globe from '@lucide/svelte/icons/globe';
import Wallet from '@lucide/svelte/icons/wallet';
import { LegalDocumentKind } from '@snapflow/api-client';
import { BILLING_PROFILE_LIMITS } from '@snapflow/schemas/billing/constants/billing-profile.constants';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import { onDestroy } from 'svelte';
import { acceptImmediatePerformanceMutationOptions } from '#lib/api/account/terms.ts';
import { updateBillingProfileMutationOptions } from '#lib/api/billing/receipts.ts';
import { getPublicConfig, legalDocument } from '#lib/api/public-config.ts';
import QueryFeedbackState from '#lib/components/feedback/query-feedback-state.svelte';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipDropdown from '#lib/components/ui/chip/chip-dropdown.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import ChipMoneyInput from '#lib/components/ui/chip/chip-money-input.svelte';
import ChipRadioCards from '#lib/components/ui/chip/chip-radio-cards.svelte';
import { CopyToClipboard } from '#lib/components/ui/clipboard/copy-to-clipboard.svelte.ts';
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
import Skeleton from '#lib/components/ui/skeleton/skeleton.svelte';
import { getAuth } from '#lib/features/auth/state/auth.svelte.ts';
import {
	DEPOSIT_PRESETS_MICRO_USD,
	presetDisabledReason,
} from '#lib/features/billing/lib/escrow/escrow-amount.ts';
import { ESCROW_HOLDS_NOTE } from '#lib/features/billing/lib/escrow/escrow-terms.ts';
import { consumptionTaxLabel } from '#lib/features/billing/lib/overview/billing-profile.ts';
import type { BillingFunding } from '#lib/features/billing/state/billing-funding.svelte.ts';
import { ConsumerDeclaration } from '#lib/features/billing/state/consumer-declaration.svelte.ts';
import { EscrowDeposit } from '#lib/features/billing/state/escrow-deposit.svelte.ts';
import { COUNTRY_OPTIONS } from '#lib/features/locations/lib/countries.ts';
import ConnectWalletMenu from '#lib/features/wallet/components/connect-wallet-menu.svelte';
import { shortAddress } from '#lib/features/wallet/lib/payment-wallet.ts';
import { TRACKING_CLOSE_HINT } from '#lib/features/wallet/lib/wallet-transaction.ts';
import { ApprovalMark } from '#lib/features/wallet/state/approval-mark.svelte.ts';
import { usdcBalanceQueryOptions } from '#lib/integrations/wallet/usdc-balance.ts';
import { settlementChain } from '#lib/integrations/wallet/wallet-networks.ts';
import { DurationStyle, formatDuration } from '#lib/utils/format.ts';
import { formatUsd, INVALID_USDC_AMOUNT_MESSAGE } from '#lib/utils/usd.ts';
import ModalIntro from '../finance/modal-intro.svelte';
import AddFundsTransfer from './add-funds-transfer.svelte';
import ConsumerOrderTerms from './consumer-order-terms.svelte';
import DepositProgress from './deposit-progress.svelte';

interface AddFundsModalProps {
	funding: BillingFunding;
}

let { funding }: AddFundsModalProps = $props();

const modal = useModal();
const steps = new ModalSteps<AddFundsStep>(AddFundsStep.Method);

const amountId = $props.id();
const publicConfig = getPublicConfig();
const settlement = publicConfig.settlement;
const auth = getAuth();
const declaration = new ConsumerDeclaration();
const saveProfile = createMutation(() => updateBillingProfileMutationOptions());
const acceptImmediatePerformance = createMutation(() =>
	acceptImmediatePerformanceMutationOptions()
);
let customerType = $state<CustomerType>(CustomerType.Consumer);
let country = $state('');
let legalName = $state('');
let immediatePerformance = $state(false);
const askPayer = $derived(declaration.loaded && !declaration.declared);
const business = $derived(customerType === CustomerType.Business);
const payerReady = $derived(
	country !== '' && !(business && legalName.trim() === '')
);
const consumerProtected = $derived(declaration.consumerProtected);
const needsRequest = $derived(declaration.needsImmediatePerformance);
const requestReady = $derived(!needsRequest || immediatePerformance);
const vatNote = $derived(
	declaration.consumptionTax
		? `Prices for usage include ${consumptionTaxLabel(declaration.consumptionTax)}. The balance is paid in USDC and is yours until it pays for usage.`
		: null
);
const source = $derived(funding.source);
const networkName = $derived(settlementChain(settlement.chainId).name);
const clipboard = new CopyToClipboard();
const deposit = new EscrowDeposit({
	settlement,
	source: () => funding.source,
	account: () => funding.account.data,
	minimum: () => funding.minimumDeposit,
	limit: () => funding.depositLimit,
	suggested: () => funding.suggestedDeposit,
});
let amountInvalid = $state(false);
const editedError = $derived(deposit.edited ? deposit.error : null);
const amountError = $derived(
	amountInvalid ? INVALID_USDC_AMOUNT_MESSAGE : editedError
);
const approval = new ApprovalMark(() => funding.source.approvals);
let releaseCredit: (() => void) | null = null;

const teamWallet = $derived(source.customer);
const teamBalance = createQuery(() =>
	usdcBalanceQueryOptions(settlement, teamWallet)
);
const teamUsdc = $derived(teamBalance.data ?? 0n);
const sweepReserve = $derived.by(() => {
	const sweep = funding.account.data?.autoSweep;
	return sweep?.enabled && sweep.terms ? BigInt(sweep.terms.reserve) : 0n;
});
const teamMovable = $derived(
	teamUsdc > sweepReserve ? teamUsdc - sweepReserve : 0n
);
const balance = $derived(
	BigInt(funding.account.data?.availableMicroUsd ?? '0')
);
const pending = $derived(deposit.pending);
const preparing = $derived(
	deposit.payer === FundingPayer.Safe && pending && !approval.approved
);
const tracking = $derived(deposit.progress !== null && !preparing);
const title = $derived.by(() => {
	if (steps.current === AddFundsStep.Amount) return PAYER_TITLES[deposit.payer];
	if (steps.current === AddFundsStep.Method && askPayer)
		return PAYER_STEP_TITLE;
	return STEP_TITLES[steps.current];
});
const view = $derived.by(() => {
	if (tracking) return TRACKING_VIEW;
	if (steps.current === AddFundsStep.Method && askPayer) return PAYER_VIEW;
	if (steps.current === AddFundsStep.Transfer && needsRequest) {
		return REQUEST_VIEW;
	}
	return steps.current;
});
const payerDetail = $derived.by(() => {
	if (deposit.payer === FundingPayer.Safe) {
		return `${formatUsd(teamUsdc.toString())} available`;
	}
	const address = funding.connected.address;
	return address ? shortAddress(address) : 'Not connected';
});
const submitLabel = $derived.by(() => {
	if (consumerProtected) return PAY_NOW_LABEL;
	return deposit.amount === null
		? 'Add'
		: `Add ${formatUsd(deposit.amount.toString())}`;
});

modal.guard({
	pending: () => pending,
	dirty: () =>
		steps.current === AddFundsStep.Amount && !tracking && deposit.edited,
});

onDestroy(() => releaseCredit?.());

function pay(payer: FundingPayer): void {
	deposit.payer = payer;
	deposit.reset();
	steps.go(AddFundsStep.Amount);
}

function back(): void {
	if (pending) return;
	steps.back();
}

function savePayer(): void {
	if (!payerReady) return;
	saveProfile.mutate({
		customerType,
		country,
		...(business && { legalName: legalName.trim() }),
	});
}

function requestImmediatePerformance(onRequested?: () => void): void {
	if (!needsRequest) {
		onRequested?.();
		return;
	}
	const organizationId = auth.activeOrganizationId;
	if (!(immediatePerformance && organizationId)) return;
	acceptImmediatePerformance.mutate(
		{
			organizationId,
			version: legalDocument(
				publicConfig,
				LegalDocumentKind.ConsumerInformation
			).current.version,
		},
		{ onSuccess: () => onRequested?.() }
	);
}

function submit(): void {
	if (steps.current !== AddFundsStep.Amount || tracking) return;
	requestImmediatePerformance(startDeposit);
}

function startDeposit(): void {
	approval.start();
	deposit.submit((transactionHash) => {
		releaseCredit?.();
		releaseCredit = funding.pending.hostCredit(transactionHash);
	});
}
</script>

{#snippet presets()}
	<fieldset
		aria-label={PRESETS_LABEL}
		class="grid min-w-0 grid-cols-2 gap-1.5 sm:flex sm:flex-wrap"
	>
		{#each DEPOSIT_PRESETS_MICRO_USD as preset (preset)}
			<Chip
				size="compact"
				class="max-sm:w-full"
				variant="secondary"
				active={deposit.amount === preset}
				aria-pressed={deposit.amount === preset}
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
				aria-pressed={deposit.amount === roomLeft}
				onclick={() => {
					deposit.amount = roomLeft;
				}}
			>
				{`Max ${formatUsd(roomLeft.toString())}`}
			</Chip>
		{/if}
	</fieldset>
{/snippet}

{#snippet backAction()}
	{#if !tracking}
		<Chip disabled={pending} onclick={back}>Back</Chip>
	{/if}
{/snippet}

<ModalHeader>{title}</ModalHeader>
<ModalBody>
	<ModalViewport key={view} direction={steps.direction}>
		{#if tracking && deposit.progress}
			<DepositProgress
				progress={deposit.progress}
				signerLabel={SIGNER_LABELS[deposit.payer]}
				{networkName}
				transactionHash={deposit.submission?.transactionHash ?? null}
			/>
		{:else if steps.current === AddFundsStep.Method && declaration.failed}
			<QueryFeedbackState
				query={declaration.failed}
				errorMessage="Couldn't load your billing details"
				variant="inline"
			/>
		{:else if steps.current === AddFundsStep.Method && !declaration.loaded}
			<Skeleton class="h-40 rounded-2xl" />
		{:else if steps.current === AddFundsStep.Method && askPayer}
			<ModalIntro description={PAYER_STEP_DESCRIPTION} />
			<ChipRadioCards
				label={PAYER_STEP_TITLE}
				options={CUSTOMER_TYPE_OPTIONS}
				disabled={saveProfile.isPending}
				bind:value={customerType}
			/>
			{#if business}
				<ModalField label="Legal name" for={`${amountId}-legal-name`} required>
					<ChipInput
						id={`${amountId}-legal-name`}
						placeholder="Company name"
						autocomplete="organization"
						maxlength={BILLING_PROFILE_LIMITS.LEGAL_NAME}
						disabled={saveProfile.isPending}
						bind:value={legalName}
					/>
				</ModalField>
			{/if}
			<ModalField label="Country" for={`${amountId}-country`} required>
				<ChipDropdown
					id={`${amountId}-country`}
					fullWidth
					aria-label="Country"
					placeholder="Select a country"
					options={COUNTRY_OPTIONS}
					searchable
					searchPlaceholder="Search countries"
					disabled={saveProfile.isPending}
					value={country}
					onChange={(next: string) => {
						country = next;
					}}
				/>
			</ModalField>
		{:else if steps.current === AddFundsStep.Method}
			<ModalIntro
				description="Add USDC to your balance. It pays hosts while your services and sandboxes run."
			/>
			{#if funding.depositLimit?.notice}
				<Notice
					title={funding.depositLimit.notice.title}
					description={funding.depositLimit.notice.description}
				/>
			{/if}
			{#if funding.suggestedDeposit !== null}
				<Notice
					tone="warning"
					title={`Add ${formatUsd(funding.suggestedDeposit.toString())} to start your rentals again`}
				/>
			{/if}
			<div class="flex flex-col gap-2">
				{#if teamMovable > 0n}
					<ModalChoice
						icon={Wallet}
						title="Team wallet"
						meta={`Move the ${formatUsd(teamMovable.toString())} waiting in your team wallet`}
						onSelect={() => pay(FundingPayer.Safe)}
					/>
				{/if}
				<ModalChoice
					icon={Globe}
					title="Browser wallet"
					meta={funding.connected.address
						? `Pay from ${shortAddress(funding.connected.address)}`
						: 'Pay from MetaMask, Rabby or another wallet'}
					onSelect={() => pay(FundingPayer.Connected)}
				/>
				<ModalChoice
					icon={ArrowDownToLine}
					title="Exchange or another wallet"
					meta={`Send USDC on ${networkName} to your deposit address`}
					onSelect={() => steps.go(AddFundsStep.Transfer)}
				/>
			</div>
			<KeyValueRow
				align="end"
				label="Current balance"
				value={formatUsd(balance.toString())}
			/>
		{:else if steps.current === AddFundsStep.Transfer}
			{#if needsRequest}
				<ConsumerOrderTerms
					bind:requested={immediatePerformance}
					needsRequest
					disabled={acceptImmediatePerformance.isPending}
				/>
			{:else if teamWallet}
				<AddFundsTransfer {funding} address={teamWallet} />
			{:else}
				<p class="text-(--text-muted) text-sm">{source.hint}</p>
			{/if}
		{:else}
			<ModalReviewSection title="From">
				<KeyValueRow
					align="end"
					label={PAYER_SOURCES[deposit.payer]}
					value={payerDetail}
				/>
			</ModalReviewSection>
			{#if deposit.payer === FundingPayer.Connected && !funding.connected.ready}
				<div class="flex justify-end">
					<ConnectWalletMenu connected={funding.connected} />
				</div>
			{/if}
			<ModalField
				label="Amount"
				for={amountId}
				error={amountError}
				errorId={`${amountId}-error`}
			>
				<ChipMoneyInput
					aria-describedby={`${amountId}-error`}
					id={amountId}
					bind:value={deposit.amount}
					bind:invalid={amountInvalid}
					placeholder="0.00"
					error={amountError !== null}
					disabled={pending}
				/>
				{@render presets()}
			</ModalField>
			<ModalReviewSection title="After this">
				<KeyValueRow
					align="end"
					label="Balance"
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
				<KeyValueRow
					align="end"
					label="Network fee"
					value={NETWORK_FEE_LABELS[deposit.payer]}
				/>
			</ModalReviewSection>
			{#if deposit.payerReason &&
				(deposit.payer === FundingPayer.Safe || funding.connected.connected)}
				<p class="text-(--text-muted) text-sm">{deposit.payerReason}</p>
			{/if}
			<p class="text-(--text-subtle) text-xs">{ESCROW_HOLDS_NOTE}</p>
			{#if consumerProtected}
				<ModalReviewSection title="Order">
					<KeyValueRow
						align="end"
						label="Total"
						value={deposit.amount === null
							? 'Enter an amount'
							: `${formatUsd(deposit.amount.toString())} in USDC`}
					/>
				</ModalReviewSection>
				{#if vatNote}
					<p class="text-(--text-muted) text-sm">{vatNote}</p>
				{/if}
				<ConsumerOrderTerms
					bind:requested={immediatePerformance}
					{needsRequest}
					disabled={pending || acceptImmediatePerformance.isPending}
				/>
			{/if}
		{/if}
	</ModalViewport>
</ModalBody>
{#if tracking}
	<ModalFooter cancelLabel="Close">
		{#snippet leading()}
			{TRACKING_CLOSE_HINT}
		{/snippet}
	</ModalFooter>
{:else if steps.current === AddFundsStep.Method && askPayer}
	<ModalFooter>
		{#snippet primary()}
			<Chip
				variant="primary"
				loading={saveProfile.isPending}
				disabled={!payerReady}
				onclick={savePayer}
			>
				Continue
			</Chip>
		{/snippet}
	</ModalFooter>
{:else if steps.current === AddFundsStep.Method}
	<ModalFooter />
{:else if steps.current === AddFundsStep.Transfer}
	<ModalFooter secondary={backAction}>
		{#snippet primary()}
			{#if needsRequest}
				<Chip
					variant="primary"
					loading={acceptImmediatePerformance.isPending}
					disabled={!immediatePerformance}
					onclick={() => requestImmediatePerformance()}
				>
					Continue
				</Chip>
			{:else if teamWallet}
				<Chip
					variant="primary"
					leftIcon={clipboard.copied ? Check : Copy}
					onclick={() => void clipboard.copy(teamWallet)}
				>
					{clipboard.label('Copy address')}
				</Chip>
			{/if}
		{/snippet}
	</ModalFooter>
{:else}
	<ModalFooter secondary={backAction}>
		{#snippet primary()}
			<Chip
				variant="primary"
				loading={pending || acceptImmediatePerformance.isPending}
				disabled={!(deposit.ready && requestReady)}
				onclick={submit}
			>
				{submitLabel}
			</Chip>
		{/snippet}
	</ModalFooter>
{/if}
