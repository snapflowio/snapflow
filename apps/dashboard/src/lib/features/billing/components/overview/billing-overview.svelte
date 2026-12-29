<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { FundingDialog } from '@snapflow/schemas/billing/constants/funding-dialog.constants';
import QueryFeedbackState from '#lib/components/feedback/query-feedback-state.svelte';
import QueryView from '#lib/components/feedback/query-view.svelte';
import RefreshNotice from '#lib/components/feedback/refresh-notice.svelte';
import PageColumn from '#lib/components/page/page-column.svelte';
import Stat from '#lib/components/stat/stat.svelte';
import StatGroup from '#lib/components/stat/stat-group.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import DailySpendChart from '#lib/features/billing/components/daily-spend-chart.svelte';
import FundingSetupChecklist from '#lib/features/billing/components/funding-setup-checklist.svelte';
import { holdsFunds } from '#lib/features/billing/lib/escrow/escrow-balance.ts';
import {
	dailySpendPoints,
	hasDailySpend,
} from '#lib/features/billing/lib/usage/daily-spend.ts';
import { getBillingActions } from '#lib/features/billing/state/billing-actions.svelte.ts';
import { BillingFunding } from '#lib/features/billing/state/billing-funding.svelte.ts';
import { BillingDialogs } from '#lib/features/billing/state/funding-dialog-request.svelte.ts';
import AttentionNotices from '#lib/features/home/components/attention-notices.svelte';
import {
	AttentionArea,
	AttentionSeverity,
} from '#lib/features/home/lib/attention-item.ts';
import { getAttention } from '#lib/features/home/state/attention.svelte.ts';
import BalanceStat from './balance-stat.svelte';
import ChargesSection from './charges-section.svelte';
import MonthSpendStat from './month-spend-stat.svelte';
import PaymentsSection from './payments-section.svelte';
import PendingEscrowList from './pending-escrow-list.svelte';
import RecentActivitySection from './recent-activity-section.svelte';
import TeamWalletStat from './team-wallet-stat.svelte';

const billing = getBillingActions();
const attention = getAttention();
const funding = new BillingFunding(() => billing.canManage);
const dialogs = new BillingDialogs(funding);
const showsChart = $derived(
	funding.overview.data
		? hasDailySpend(
				dailySpendPoints(
					funding.overview.data.daily,
					new Date(funding.overview.data.observedAt)
				)
			)
		: false
);
const showsChecklist = $derived(
	!(funding.account.isLoadingError || funding.setupComplete)
);
const showsSummary = $derived(
	!showsChecklist ||
		(funding.account.data !== undefined && holdsFunds(funding.account.data))
);
const notices = $derived(
	attention
		.issuesIn(AttentionArea.Billing)
		.filter(
			(item) => !showsChecklist || item.severity === AttentionSeverity.Blocking
		)
);
const pendingDeposits = $derived(
	funding.pending.rows.some((row) => row.kind === 'deposit')
);
</script>

<PageColumn title="Billing" description="Balance, payments and recent charges.">
	<AttentionNotices items={notices} />
	{#if funding.account.isRefetchError}
		<RefreshNotice
			message="Could not refresh your balance. It may be out of date."
			retrying={funding.account.isFetching}
			onRetry={funding.account.refetch}
		/>
	{/if}
	{#if funding.account.isLoadingError}
		<QueryFeedbackState
			query={funding.account}
			errorMessage="Couldn't load your balance"
			variant="inline"
		/>
	{/if}
	{#if showsChecklist && funding.steps}
		<FundingSetupChecklist
			steps={funding.steps}
			canManage={funding.canManage}
			signReason={funding.signReason}
			onAction={dialogs.show}
		/>
	{/if}
	{#if showsSummary && !funding.account.isLoadingError}
		<StatGroup label="Billing summary">
			{#if funding.account.data}
				<BalanceStat
					account={funding.account.data}
					canManage={funding.canManage}
					fundingReturn={funding.fundingReturn}
					hasPendingDeposits={pendingDeposits}
					onAddFunds={() => dialogs.show(FundingDialog.Deposit)}
					onWithdraw={() => dialogs.show(FundingDialog.Withdraw)}
				/>
			{:else}
				<Stat size="lg" label="Available balance" loading />
			{/if}
			<MonthSpendStat
				overview={funding.overview.data}
				canManage={funding.canManage}
				onEditLimit={() => dialogs.show(FundingDialog.SpendLimits)}
			/>
			<TeamWalletStat {funding} />
		</StatGroup>
		{#if funding.depositLimit?.notice}
			<Notice
				title={funding.depositLimit.notice.title}
				description={funding.depositLimit.notice.description}
			/>
		{/if}
	{/if}

	{#if funding.account.data}
		<PendingEscrowList
			account={funding.account.data}
			rows={funding.pending.rows}
			delayed={funding.pending.delayed}
			source={funding.source}
			wallet={funding.wallet}
			canManage={funding.canManage}
		/>
	{/if}

	<QueryView
		query={funding.overview}
		errorMessage="Couldn't load this month's spend"
		variant="inline"
		pending={null}
	>
		{#snippet children(overview)}
			{#if showsChart}
				<DailySpendChart {overview} />
			{/if}
		{/snippet}
	</QueryView>

	<ChargesSection />
	<PaymentsSection {funding} {dialogs} />
	<RecentActivitySection />
</PageColumn>
