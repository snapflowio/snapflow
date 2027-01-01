<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import {
	type HostEarningsSummary,
	HostWithdrawalState,
	type PaymentWallet,
} from '@snapflow/api-client';
import { getPublicConfig } from '#lib/api/public-config.ts';
import InfoTooltip from '#lib/components/page/info-tooltip.svelte';
import { EMPTY_CELL_PLACEHOLDER } from '#lib/components/resource/table/resource-table.ts';
import Stat from '#lib/components/stat/stat.svelte';
import StatGroup, { statColumns } from '#lib/components/stat/stat-group.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import Money from '#lib/components/ui/money.svelte';
import StatusDot from '#lib/components/ui/status/status-dot.svelte';
import StatusLabel from '#lib/components/ui/status/status-label.svelte';
import { WELL_FOOTER_LINK_CLASS } from '#lib/features/billing/lib/overview/well-footer-link.ts';
import {
	automaticPayoutNote,
	BLOCKED_BY_LAW_NOTE,
	FUNDED_UNPAID_NOTE,
	LOCK_NOTE,
	shortDate,
	unsignedNote,
	WITHDRAWAL_FAILED_NOTE,
	withdrawalBlockedReason,
} from '#lib/features/earnings/lib/earnings-copy.ts';
import {
	HELD_STATUS,
	statusLabelProps,
	walletReadiness,
} from '#lib/features/earnings/lib/earnings-status.ts';
import { shortAddress } from '#lib/features/wallet/lib/payment-wallet.ts';
import ArrowDownToLine from '~icons/keyline-icons/arrow-down-to-line-two-tone';
import Wallet from '~icons/keyline-icons/wallet-two-tone';

const BASE_STAT_COUNT = 6;

interface EarningsStatsProps {
	summary: HostEarningsSummary | undefined;
	wallet: PaymentWallet | undefined;
	showBlocked: boolean;
	manageReason?: string;
	onChangeWallet: () => void;
	onWithdraw: () => void;
}

let {
	summary,
	wallet,
	showBlocked,
	manageReason,
	onChangeWallet,
	onWithdraw,
}: EarningsStatsProps = $props();

const { unsignedUsageWriteOffDays } = getPublicConfig().settlement;
const readiness = $derived(walletReadiness(wallet?.sanctionsStatus));
const withdrawing = $derived(
	summary?.withdrawal.state === HostWithdrawalState.InProgress
);
const withdrawReason = $derived(
	manageReason ?? (summary && withdrawalBlockedReason(summary.withdrawal))
);
const columns = $derived(statColumns(BASE_STAT_COUNT + (showBlocked ? 1 : 0)));
</script>

{#snippet unpaidFooter()}
	{#if summary && summary.heldReasons.length > 0}
		<ul class="flex flex-col gap-1">
			{#each summary.heldReasons as held (held.reason)}
				<li class="flex items-center gap-x-1.5">
					<StatusLabel {...statusLabelProps(HELD_STATUS[held.reason])} />
					<Money microUsd={held.amountMicroUsd} />
				</li>
			{/each}
		</ul>
	{/if}
{/snippet}

{#snippet lockedFooter()}
	{#if summary?.nextUnlockAt}
		<p>Next unlock {shortDate(summary.nextUnlockAt)}</p>
	{/if}
{/snippet}

{#snippet withdrawAction()}
	<Chip
		variant="secondary"
		size="compact"
		leftIcon={ArrowDownToLine}
		disabledReason={withdrawReason}
		disabled={!summary}
		loading={withdrawing}
		onclick={onWithdraw}
	>
		{withdrawing ? 'Withdrawing' : 'Withdraw'}
	</Chip>
{/snippet}

{#snippet withdrawFooter()}
	{#if summary?.withdrawal.lastAttemptFailed}
		<p class="text-(--text-error)">{WITHDRAWAL_FAILED_NOTE}</p>
	{/if}
{/snippet}

{#snippet paidFooter()}
	{#if summary}
		<p>Posted this year <Money microUsd={summary.postedThisYearMicroUsd} /></p>
	{/if}
{/snippet}

{#snippet walletAction()}
	{#if !wallet}
		<Chip
			variant="primary"
			disabledReason={manageReason}
			onclick={onChangeWallet}
		>
			Set payout wallet
		</Chip>
	{/if}
{/snippet}

{#snippet walletFooter()}
	<p class="flex items-center gap-x-1.5">
		<StatusDot label={readiness.label} tone={readiness.tone} />
		{#if readiness.description}
			<InfoTooltip content={readiness.description} />
		{/if}
	</p>
	{#if wallet}
		<Chip
			variant="ghost"
			size="compact"
			leftIcon={Wallet}
			class={WELL_FOOTER_LINK_CLASS}
			disabledReason={manageReason}
			onclick={onChangeWallet}
		>
			Change wallet
		</Chip>
	{/if}
{/snippet}

<StatGroup label="Earnings summary" {columns}>
	<Stat
		size="lg"
		label="Unpaid"
		info={FUNDED_UNPAID_NOTE}
		loading={!summary}
		footer={unpaidFooter}
	>
		{#if summary}
			<Money microUsd={summary.accruedUnpostedMicroUsd} />
		{/if}
	</Stat>
	<Stat
		size="lg"
		label="Not signed by customers yet"
		info={unsignedNote(unsignedUsageWriteOffDays)}
		loading={!summary}
	>
		{#if summary}
			<Money microUsd={summary.unsignedMicroUsd} />
		{/if}
	</Stat>
	<Stat
		size="lg"
		label="Locked"
		info={LOCK_NOTE}
		loading={!summary}
		footer={lockedFooter}
	>
		{#if summary}
			<Money microUsd={summary.lockedMicroUsd} />
		{/if}
	</Stat>
	<Stat
		size="lg"
		label="Withdrawable"
		info={summary ? automaticPayoutNote(summary) : undefined}
		loading={!summary}
		actions={withdrawAction}
		footer={withdrawFooter}
	>
		{#if summary}
			<Money microUsd={summary.availableMicroUsd} />
		{/if}
	</Stat>
	{#if showBlocked}
		<Stat
			size="lg"
			label="Blocked by law"
			info={BLOCKED_BY_LAW_NOTE}
			loading={!summary}
		>
			{#if summary}
				<Money microUsd={summary.blockedMicroUsd} />
			{/if}
		</Stat>
	{/if}
	<Stat
		size="lg"
		label="Paid out this year"
		loading={!summary}
		footer={paidFooter}
	>
		{#if summary}
			<Money microUsd={summary.withdrawnThisYearMicroUsd} />
		{/if}
	</Stat>
	<Stat
		size="lg"
		label="Payout wallet"
		actions={wallet ? undefined : walletAction}
		footer={walletFooter}
	>
		{#if wallet}
			<span class="mono-id whitespace-nowrap"
				>{shortAddress(wallet.address)}</span
			>
		{:else}
			<span class="text-(--text-subtle)">{EMPTY_CELL_PLACEHOLDER}</span>
		{/if}
	</Stat>
</StatGroup>
