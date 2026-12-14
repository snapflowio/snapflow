<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import {
	type AutoTopUp,
	AutoTopUpStatus,
	type BillingBudget,
	type EscrowSignerGrant,
	EscrowSignerStatus,
	type PendingAutoTopUpChange,
} from '@snapflow/api-client';
import type {
	StatusRingShape,
	StatusRingTone,
} from '#lib/components/ui/status/status-ring.svelte';
import {
	AutoTopUpState,
	autoTopUpFailureMessage,
	autoTopUpState,
	pendingAutoTopUpLabel,
} from '#lib/features/billing/lib/auto-top-up-state.ts';
import { shortAddress } from '#lib/features/wallet/lib/payment-wallet.ts';
import {
	DurationStyle,
	formatDate,
	formatDuration,
} from '#lib/utils/format.ts';
import { formatHourlyPrice, formatUsd } from '#lib/utils/usd.ts';

interface RowStatus {
	label: string;
	shape: StatusRingShape;
	tone: StatusRingTone;
	live?: boolean;
}

interface AutoTopUpRow {
	autoTopUp: AutoTopUp;
	state: AutoTopUpState;
	pending: PendingAutoTopUpChange | null;
	label: string;
}

const BUDGET_MODE_LABELS = {
	alert: 'Warn only',
	block_new: 'Block new sandboxes',
} as const satisfies Record<BillingBudget['mode'], string>;
const NO_LIMIT_LABEL = 'No limit';
const AUTO_TOP_UP_DESCRIPTION =
	'Refills your balance from a wallet when it runs low.';
const AUTO_SWEEP_DESCRIPTION =
	'Moves USDC sent to the team wallet into your balance.';
const AUTOMATIC_PAYMENTS_DESCRIPTION =
	'Pays your hosts from your balance, up to an hourly and a total limit.';
const SPEND_LIMIT_DESCRIPTION =
	'Warns you or stops new sandboxes once the month reaches it.';

const NEW_CONTRACT_INFO =
	'Snapflow moved to a new deposit router, so the paying wallet sets your last terms again.';
const NOT_ENABLED_INFO =
	'The terms are saved on chain, but Snapflow does not top up from this wallet until you turn it on.';
const CONFIRMING_INFO = 'Waiting for the transaction to confirm.';

function payerLabel(autoTopUp: AutoTopUp): string {
	return autoTopUp.payerIsTeamWallet
		? 'Snapflow wallet'
		: shortAddress(autoTopUp.payerAddress);
}

function autoTopUpRowStatus({
	autoTopUp,
	state,
	pending,
}: AutoTopUpRow): RowStatus {
	const terms = autoTopUp.terms;
	switch (state) {
		case AutoTopUpState.Confirming:
			return {
				label: pendingAutoTopUpLabel(pending),
				shape: 'dashed',
				tone: 'neutral',
				live: true,
			};
		case AutoTopUpState.On:
			return {
				label: terms
					? `On · ${formatUsd(terms.amount)} when below ${formatUsd(terms.threshold)}`
					: 'On',
				shape: 'check',
				tone: 'success',
			};
		case AutoTopUpState.NotEnabled:
			return { label: 'Not turned on', shape: 'alert', tone: 'warning' };
		case AutoTopUpState.Paused:
			return { label: 'Paused by you', shape: 'paused', tone: 'warning' };
		case AutoTopUpState.Failing:
			return { label: 'Failing', shape: 'cross', tone: 'error' };
		case AutoTopUpState.OffOnNewContract:
			return {
				label: 'Off on the new contract',
				shape: 'alert',
				tone: 'warning',
			};
		case AutoTopUpState.Off:
			return { label: 'Off', shape: 'empty', tone: 'neutral' };
	}
}

function topUpTimes(autoTopUp: AutoTopUp): string | undefined {
	const parts = [
		autoTopUp.lastTopUpAt
			? `Last top-up ${formatDate(autoTopUp.lastTopUpAt)}`
			: null,
		autoTopUp.nextTopUpAt
			? `next from ${formatDate(autoTopUp.nextTopUpAt)}`
			: null,
	].filter((part) => part !== null);
	return parts.length > 0 ? parts.join(' · ') : undefined;
}

function autoTopUpInfo({
	autoTopUp,
	state,
	pending,
}: AutoTopUpRow): string | undefined {
	switch (state) {
		case AutoTopUpState.Confirming:
			return pending
				? `${CONFIRMING_INFO} Transaction ${pending.transactionHash}.`
				: CONFIRMING_INFO;
		case AutoTopUpState.Failing:
			return autoTopUp.failure
				? autoTopUpFailureMessage(autoTopUp.failure)
				: undefined;
		case AutoTopUpState.NotEnabled:
			return NOT_ENABLED_INFO;
		case AutoTopUpState.Paused:
			return autoTopUp.pausedAt
				? `Paused ${formatDate(autoTopUp.pausedAt)}. Saving new terms also resumes it.`
				: undefined;
		case AutoTopUpState.OffOnNewContract:
			return NEW_CONTRACT_INFO;
		default:
			return topUpTimes(autoTopUp);
	}
}

const AUTO_TOP_UP_CHANGE_LABELS = {
	[AutoTopUpState.Off]: 'Set up',
	[AutoTopUpState.OffOnNewContract]: 'Set up again',
	[AutoTopUpState.NotEnabled]: 'Change',
	[AutoTopUpState.Confirming]: 'Change',
	[AutoTopUpState.On]: 'Change',
	[AutoTopUpState.Paused]: 'Change',
	[AutoTopUpState.Failing]: 'Fix',
} as const satisfies Record<AutoTopUpState, string>;

function signerStatus(grant: EscrowSignerGrant | null): RowStatus {
	if (!grant) return { label: 'Off', shape: 'empty', tone: 'neutral' };
	switch (grant.status) {
		case EscrowSignerStatus.Active:
			return {
				label: `Up to ${formatHourlyPrice(grant.hourlyCap)}`,
				shape: 'check',
				tone: 'success',
			};
		case EscrowSignerStatus.Thawing:
			return { label: 'Stopping', shape: 'paused', tone: 'warning' };
		case EscrowSignerStatus.Revocable:
			return { label: 'Stopped', shape: 'paused', tone: 'warning' };
		case EscrowSignerStatus.Revoked:
			return { label: 'Off · key revoked', shape: 'empty', tone: 'neutral' };
		case EscrowSignerStatus.Expired:
			return { label: 'Expired', shape: 'cross', tone: 'error' };
	}
}

function listedAutoTopUp(autoTopUp: AutoTopUp): boolean {
	return (
		autoTopUp.status !== AutoTopUpStatus.Off || autoTopUp.previousTerms !== null
	);
}
</script>

<script lang="ts">
import ExternalLink from '@lucide/svelte/icons/external-link';
import Pause from '@lucide/svelte/icons/pause';
import Power from '@lucide/svelte/icons/power';
import { createMutation } from '@tanstack/svelte-query';
import { getAddress } from 'viem';
import { getPublicConfig } from '#lib/api/public-config.ts';
import {
	disableAutoSweepMutationOptions,
	disableAutoTopUpMutationOptions,
	enableAutoSweepMutationOptions,
	pauseAutoTopUpMutationOptions,
	revokeSignerMutationOptions,
	thawSignerMutationOptions,
} from '#lib/api/settlement/escrow-writes.ts';
import Play from '#lib/components/icons/play.svelte';
import Trash from '#lib/components/icons/trash.svelte';
import {
	hasVisibleRowActions,
	type ResourceRowAction,
} from '#lib/components/resource/resource-row-action.ts';
import ResourceRowActions from '#lib/components/resource/resource-row-actions.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import SettingsSection from '#lib/components/settings/settings-section.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipModalConfirm from '#lib/components/ui/chip-modal/chip-modal-confirm.svelte';
import StatusLabel from '#lib/components/ui/status/status-label.svelte';
import {
	AUTO_SWEEP_SETUP,
	autoSweepStatus,
} from '#lib/features/billing/lib/auto-sweep.ts';
import { pendingAutoTopUpChange } from '#lib/features/billing/lib/auto-top-up-state.ts';
import { signerSpentLabel } from '#lib/features/billing/lib/signer-budget.ts';
import type { BillingFunding } from '#lib/features/billing/state/billing-funding.svelte.ts';
import type { BillingDialogs } from '#lib/features/billing/state/funding-dialog-request.svelte.ts';
import { FundingPayer } from '#lib/features/billing/state/funding-source.svelte.ts';
import {
	explorerName,
	explorerTransactionUrl,
	openExplorer,
} from '#lib/features/wallet/lib/explorer.ts';
import { FundingDialog } from '#lib/routing/funding-dialog.ts';

type PaymentsConfirm =
	| 'auto-top-up-off'
	| 'auto-sweep-off'
	| 'stop-payments'
	| 'revoke-key';

interface PaymentsSectionProps {
	funding: BillingFunding;
	dialogs: BillingDialogs;
}

let { funding, dialogs }: PaymentsSectionProps = $props();

const { chainId } = getPublicConfig().settlement;
const disable = createMutation(() => disableAutoTopUpMutationOptions());
const pause = createMutation(() => pauseAutoTopUpMutationOptions());
const sweepOn = createMutation(() => enableAutoSweepMutationOptions());
const sweepOff = createMutation(() => disableAutoSweepMutationOptions());
const thaw = createMutation(() => thawSignerMutationOptions());
const revoke = createMutation(() => revokeSignerMutationOptions());
let confirming = $state<PaymentsConfirm | null>(null);
let turningOff = $state.raw<AutoTopUp | null>(null);

const canManage = $derived(funding.canManage);
const signReason = $derived(
	funding.signing ? null : funding.source.hintFor(canManage)
);
const autoTopUpRows = $derived<AutoTopUpRow[]>(
	(funding.autoTopUps.data?.items ?? []).filter(listedAutoTopUp).map((item) => {
		const pending = pendingAutoTopUpChange(
			funding.pending.autoTopUpChanges,
			item.payerAddress
		);
		return {
			autoTopUp: item,
			pending,
			state: autoTopUpState(item, pending),
			label: `Auto top-up · ${payerLabel(item)}`,
		};
	})
);
const sweep = $derived(funding.account.data?.autoSweep ?? null);
const sweepStatus = $derived(sweep ? autoSweepStatus(sweep) : null);
const automationNote = $derived(funding.depositLimit?.automationNote ?? null);
const sweepInfo = $derived(
	sweep?.enabled && !sweep.failure
		? withAutomationNote(sweepStatus?.info)
		: sweepStatus?.info
);
const delegation = $derived(funding.delegation.data);
const grant = $derived(delegation?.delegatedSigner ?? null);
const budget = $derived(funding.budget.data);
const limit = $derived(funding.overview.data?.month.limitMicroUsd);
const spendStatus = $derived.by((): RowStatus => {
	if (limit === undefined) {
		return { label: NO_LIMIT_LABEL, shape: 'empty', tone: 'neutral' };
	}
	const mode = budget ? ` · ${BUDGET_MODE_LABELS[budget.mode]}` : '';
	return {
		label: `${formatUsd(limit)}/mo${mode}`,
		shape: 'check',
		tone: 'success',
	};
});
const signerInfo = $derived.by((): string | undefined => {
	if (!delegation) return undefined;
	const thaw = `Lowering the hourly limit takes ${formatDuration(delegation.windows.signerThawSeconds, DurationStyle.Long)}.`;
	return grant?.status === EscrowSignerStatus.Active
		? `${signerSpentLabel(grant)}. Expires ${formatDate(grant.expiresAt)}. ${thaw}`
		: thaw;
});
const signerAddress = $derived(
	grant?.signerAddress ?? delegation?.delegatedSignerAddress ?? null
);
const sweepActions = $derived<ResourceRowAction[]>([
	{
		label: 'Turn off',
		icon: Power,
		destructive: true,
		visible: sweep?.enabled === true,
		disabledReason: signReason ?? undefined,
		onSelect: () => {
			confirming = 'auto-sweep-off';
		},
	},
]);
const signerActions = $derived<ResourceRowAction[]>([
	{
		label: 'Stop automatic payments',
		icon: Power,
		destructive: true,
		visible: grant?.status === EscrowSignerStatus.Active,
		disabledReason: signReason ?? undefined,
		onSelect: () => {
			confirming = 'stop-payments';
		},
	},
	{
		label: 'Revoke key',
		icon: Trash,
		destructive: true,
		visible:
			grant?.status === EscrowSignerStatus.Thawing ||
			grant?.status === EscrowSignerStatus.Revocable,
		disabledReason:
			grant?.status === EscrowSignerStatus.Thawing
				? 'Available once the key stops'
				: (signReason ?? undefined),
		onSelect: () => {
			confirming = 'revoke-key';
		},
	},
]);

function withAutomationNote(info: string | undefined): string | undefined {
	if (!automationNote) return info;
	return info ? `${automationNote} ${info}` : automationNote;
}

function rowInfo(row: AutoTopUpRow): string | undefined {
	const info = autoTopUpInfo(row);
	return row.state === AutoTopUpState.On ? withAutomationNote(info) : info;
}

function payerOf(autoTopUp: AutoTopUp): FundingPayer {
	return autoTopUp.payerIsTeamWallet
		? FundingPayer.Safe
		: FundingPayer.Connected;
}

function turnOffReason(autoTopUp: AutoTopUp): string | undefined {
	if (funding.source.controlsPayer(autoTopUp.payerAddress)) return undefined;
	return autoTopUp.payerIsTeamWallet
		? (signReason ?? undefined)
		: `Connect ${shortAddress(autoTopUp.payerAddress)} to turn it off`;
}

function autoTopUpActions(row: AutoTopUpRow): ResourceRowAction[] {
	const { autoTopUp, state, pending } = row;
	const pendingHref = pending
		? explorerTransactionUrl(chainId, pending.transactionHash)
		: null;
	const payer = getAddress(autoTopUp.payerAddress);
	return [
		{
			label: `View on ${explorerName(chainId)}`,
			icon: ExternalLink,
			visible: pendingHref !== null,
			onSelect: () => {
				if (pendingHref) openExplorer(pendingHref);
			},
		},
		{
			label: 'Turn on',
			icon: Play,
			visible: state === AutoTopUpState.NotEnabled,
			disabledReason: pause.isPending ? 'Turning on' : undefined,
			onSelect: () => pause.mutate({ payer, paused: false }),
		},
		{
			label: 'Pause',
			icon: Pause,
			visible: state === AutoTopUpState.On || state === AutoTopUpState.Failing,
			disabledReason: pause.isPending ? 'Pausing' : undefined,
			onSelect: () => pause.mutate({ payer, paused: true }),
		},
		{
			label: 'Resume',
			icon: Play,
			visible: state === AutoTopUpState.Paused,
			disabledReason: pause.isPending ? 'Resuming' : undefined,
			onSelect: () => pause.mutate({ payer, paused: false }),
		},
		{
			label: 'Turn off',
			icon: Power,
			destructive: true,
			visible: Boolean(autoTopUp.terms) && state !== AutoTopUpState.Confirming,
			disabledReason: turnOffReason(autoTopUp),
			onSelect: () => {
				turningOff = autoTopUp;
				confirming = 'auto-top-up-off';
			},
		},
	];
}

function showAutoTopUp(payer: FundingPayer): void {
	funding.autoTopUpPayer = payer;
	dialogs.show(FundingDialog.AutoTopUp);
}

function closeConfirm(): void {
	confirming = null;
	turningOff = null;
}

function turnOffAutoTopUp(event: SubmitEvent): void {
	event.preventDefault();
	const autoTopUp = turningOff;
	const customer = funding.source.customer;
	if (!(autoTopUp && customer) || disable.isPending) return;
	const payer = funding.source.controlsPayer(autoTopUp.payerAddress);
	if (!payer) return;
	disable.mutate(
		{ funder: funding.source.payerFunder(payer), customer },
		{ onSuccess: closeConfirm }
	);
}

function turnOnAutoSweep(): void {
	if (!funding.signing || sweepOn.isPending) return;
	sweepOn.mutate({ funder: funding.source.funder, setup: AUTO_SWEEP_SETUP });
}

function turnOffAutoSweep(event: SubmitEvent): void {
	event.preventDefault();
	if (!funding.signing || sweepOff.isPending) return;
	sweepOff.mutate(
		{ funder: funding.source.funder },
		{ onSuccess: closeConfirm }
	);
}

function changeSigner(event: SubmitEvent): void {
	event.preventDefault();
	if (!(funding.signing && signerAddress)) return;
	const variables = {
		funder: funding.source.funder,
		signer: getAddress(signerAddress),
	};
	if (confirming === 'stop-payments') {
		thaw.mutate(variables, { onSuccess: closeConfirm });
	} else if (confirming === 'revoke-key') {
		revoke.mutate(variables, { onSuccess: closeConfirm });
	}
}
</script>

{#snippet change(dialog: FundingDialog, ready: boolean, label = 'Change')}
	{#if canManage}
		<Chip
			size="compact"
			variant="secondary"
			disabled={!ready}
			disabledReason={signReason}
			onclick={() => dialogs.show(dialog)}
		>
			{label}
		</Chip>
	{/if}
{/snippet}

{#snippet trailing(label: string, actions: readonly ResourceRowAction[])}
	{#if canManage && hasVisibleRowActions(actions)}
		<ResourceRowActions {label} {actions} reveal="always" />
	{/if}
{/snippet}

{#snippet status(row: RowStatus)}
	<StatusLabel
		class="max-w-full"
		label={row.label}
		shape={row.shape}
		tone={row.tone}
		live={row.live}
	/>
{/snippet}

<SettingsSection
	title="Payments"
	description={canManage ? (signReason ?? undefined) : undefined}
>
	{#if sweep && sweepStatus}
		<SettingsRow
			label="Move wallet USDC to balance"
			description={AUTO_SWEEP_DESCRIPTION}
			info={sweepInfo}
		>
			<span class="flex min-w-0 flex-wrap items-center gap-2 sm:justify-end">
				{@render status(sweepStatus)}
				{@render trailing('Moving wallet USDC actions', sweepActions)}
				{#if canManage && !sweep.enabled}
					<Chip
						size="compact"
						variant="secondary"
						loading={sweepOn.isPending}
						disabledReason={signReason}
						onclick={turnOnAutoSweep}
					>
						Turn on
					</Chip>
				{/if}
			</span>
		</SettingsRow>
	{/if}
	{#each autoTopUpRows as row (row.autoTopUp.payerAddress)}
		<SettingsRow
			label={row.label}
			description={AUTO_TOP_UP_DESCRIPTION}
			info={rowInfo(row)}
		>
			<span class="flex min-w-0 flex-wrap items-center gap-2 sm:justify-end">
				{@render status(autoTopUpRowStatus(row))}
				{@render trailing(`${row.label} actions`, autoTopUpActions(row))}
				{#if canManage}
					<Chip
						size="compact"
						variant="secondary"
						onclick={() => showAutoTopUp(payerOf(row.autoTopUp))}
					>
						{AUTO_TOP_UP_CHANGE_LABELS[row.state]}
					</Chip>
				{/if}
			</span>
		</SettingsRow>
	{:else}
		<SettingsRow label="Auto top-up" description={AUTO_TOP_UP_DESCRIPTION}>
			<span class="flex min-w-0 flex-wrap items-center gap-2 sm:justify-end">
				{@render status({ label: 'Off', shape: 'empty', tone: 'neutral' })}
				{#if canManage}
					<Chip
						size="compact"
						variant="secondary"
						disabled={!funding.autoTopUps.isSuccess}
						onclick={() => showAutoTopUp(FundingPayer.Connected)}
					>
						Set up
					</Chip>
				{/if}
			</span>
		</SettingsRow>
	{/each}
	<SettingsRow
		label="Automatic payments"
		description={AUTOMATIC_PAYMENTS_DESCRIPTION}
		info={signerInfo}
	>
		<span class="flex min-w-0 flex-wrap items-center gap-2 sm:justify-end">
			{#if delegation}
				{@render status(signerStatus(grant))}
			{/if}
			{@render trailing('Automatic payments actions', signerActions)}
			{@render change(
				FundingDialog.AutomaticPayments,
				funding.delegation.isSuccess
			)}
		</span>
	</SettingsRow>
	<SettingsRow label="Spend limit" description={SPEND_LIMIT_DESCRIPTION}>
		<span class="flex min-w-0 flex-wrap items-center gap-2 sm:justify-end">
			{@render status(spendStatus)}
			{#if canManage}
				<Chip
					size="compact"
					variant="secondary"
					disabled={!funding.budget.isSuccess}
					onclick={() => dialogs.show(FundingDialog.SpendLimits)}
				>
					Change
				</Chip>
			{/if}
		</span>
	</SettingsRow>
</SettingsSection>

<ChipModalConfirm
	bind:open={
		() => confirming === 'auto-top-up-off',
		(open) => {
	if (!open) closeConfirm();
}
	}
	title="Turn off auto top-up"
	text={[
		turningOff
			? `Snapflow stops refilling your balance from ${payerLabel(turningOff)}. `
			: 'Snapflow stops refilling your balance. ',
		{
			text: 'Running sandboxes stop when the balance runs out unless you add funds.',
			error: true,
		},
	]}
	pending={disable.isPending}
	onsubmit={turnOffAutoTopUp}
>
	{#snippet confirm()}
		<Chip type="submit" variant="destructive" loading={disable.isPending}>
			Turn off
		</Chip>
	{/snippet}
</ChipModalConfirm>

<ChipModalConfirm
	bind:open={
		() => confirming === 'auto-sweep-off',
		(open) => {
	if (!open) closeConfirm();
}
	}
	title="Stop moving wallet USDC"
	text={[
		'USDC sent to the team wallet stays there instead of moving to your balance. ',
		{
			text: 'Sandboxes cannot spend it until you turn this on again or deposit it.',
			error: true,
		},
	]}
	pending={sweepOff.isPending}
	onsubmit={turnOffAutoSweep}
>
	{#snippet confirm()}
		<Chip type="submit" variant="destructive" loading={sweepOff.isPending}>
			Turn off
		</Chip>
	{/snippet}
</ChipModalConfirm>

<ChipModalConfirm
	bind:open={
		() => confirming === 'stop-payments' || confirming === 'revoke-key',
		(open) => {
	if (!open) closeConfirm();
}
	}
	title={confirming === 'revoke-key'
		? 'Revoke the payment key'
		: 'Stop automatic payments'}
	text={confirming === 'revoke-key'
		? [
				'The key can never pay again. ',
				{
					text: 'Running sandboxes are held once their payments fall behind.',
					error: true,
				},
			]
		: [
				'Snapflow stops paying hosts with this key now. ',
				{
					text: delegation
						? `Running sandboxes are held once payments fall behind. You can revoke the key after ${formatDuration(delegation.windows.signerThawSeconds, DurationStyle.Long)}.`
						: 'Running sandboxes are held once payments fall behind.',
					error: true,
				},
			]}
	pending={thaw.isPending || revoke.isPending}
	onsubmit={changeSigner}
>
	{#snippet confirm()}
		<Chip
			type="submit"
			variant="destructive"
			loading={thaw.isPending || revoke.isPending}
		>
			{confirming === 'revoke-key' ? 'Revoke key' : 'Stop payments'}
		</Chip>
	{/snippet}
</ChipModalConfirm>
