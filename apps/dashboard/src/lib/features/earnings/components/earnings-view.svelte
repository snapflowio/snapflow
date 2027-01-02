<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import PageSection from '#lib/components/detail/page-section.svelte';
import StatusBlock from '#lib/components/detail/status-block.svelte';
import FeedbackState from '#lib/components/feedback/feedback-state.svelte';
import RefreshNotice from '#lib/components/feedback/refresh-notice.svelte';
import type { HeaderAction } from '#lib/components/page/header-actions.ts';
import PageColumn from '#lib/components/page/page-column.svelte';
import ResourceFilterChips from '#lib/components/resource/filter/resource-filter-chips.svelte';
import type { ResourceFilterTag } from '#lib/components/resource/resource-options.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipSwitch from '#lib/components/ui/chip/chip-switch.svelte';
import {
	EARNINGS_SEGMENTS,
	EarningsView,
	isEarningsView,
} from '#lib/features/earnings/lib/earnings-params.ts';
import { EarningsOffsets } from '#lib/features/earnings/state/earnings-offsets.svelte.ts';
import { EarningsPage } from '#lib/features/earnings/state/earnings-page.svelte.ts';
import { EarningsPostings } from '#lib/features/earnings/state/earnings-postings.svelte.ts';
import { PayoutHistory } from '#lib/features/earnings/state/payout-history.svelte.ts';
import AttentionNotices from '#lib/features/home/components/attention-notices.svelte';
import { AttentionArea } from '#lib/features/home/lib/attention-item.ts';
import { PayoutAttentionId } from '#lib/features/home/lib/payout-attention.ts';
import { getAttention } from '#lib/features/home/state/attention.svelte.ts';
import ArrowRight from '~icons/keyline-icons/arrow-right-two-tone';
import FileText from '~icons/keyline-icons/file-text-two-tone';
import HandCoins from '~icons/keyline-icons/hand-coins-two-tone';
import EarningsOffsetsTable from './earnings-offsets-table.svelte';
import EarningsPostingsTable from './earnings-postings-table.svelte';
import EarningsReductionsTable from './earnings-reductions-table.svelte';
import EarningsStats from './earnings-stats.svelte';
import PayoutChangeNotice from './payout-change-notice.svelte';
import PayoutHistoryTable from './payout-history.svelte';
import TaxFormBanner from './tax-form-banner.svelte';

const MACHINE_FILTER_FIELD = 'Machine';

const page = new EarningsPage();
const postings = new EarningsPostings(() => page.machineFilter);
const offsets = new EarningsOffsets();
const history = new PayoutHistory();
const attention = getAttention();

const NOTICES_SHOWN_ON_PAGE: ReadonlySet<string> = new Set([
	PayoutAttentionId.UnapprovedChange,
	PayoutAttentionId.TaxFormRequired,
]);

const payoutIssues = $derived(
	attention
		.issuesIn(AttentionArea.Payouts)
		.filter((item) => !NOTICES_SHOWN_ON_PAGE.has(item.id))
);

const filterTags = $derived<ResourceFilterTag[]>(
	page.view === EarningsView.Postings && page.machineFilter
		? [
				{
					field: MACHINE_FILTER_FIELD,
					value: page.machineName(page.machineFilter),
					onRemove: page.clearMachineFilter,
				},
			]
		: []
);

const actions: HeaderAction[] = [
	{
		id: 'export',
		kind: 'secondary',
		label: 'Export statement',
		icon: FileText,
		onSelect: page.openExport,
	},
];
</script>

{#snippet historyActions()}
	<ResourceFilterChips {filterTags} />
	<ChipSwitch
		aria-label="History view"
		size="compact"
		options={EARNINGS_SEGMENTS}
		value={page.view}
		onChange={(value) => {
			if (isEarningsView(value)) page.setView(value);
		}}
	/>
{/snippet}

{#snippet setUpAction()}
	<Chip
		variant="primary"
		rightIcon={ArrowRight}
		disabledReason={page.manageReason}
		onclick={page.openWalletChange}
	>
		Set payout wallet
	</Chip>
{/snippet}

<PageColumn
	title="Earnings"
	description="What Snapflow pays you for your machines' work, and what was paid out."
	{actions}
	pending={page.summary.isFetching && page.summary.data !== undefined}
	class="gap-y-8"
>
	{#if page.taxFormNeeded}
		<TaxFormBanner />
	{/if}
	<AttentionNotices items={payoutIssues} />
	<PayoutChangeNotice changes={page.payoutChanges} />
	{#if page.firstRun}
		<StatusBlock
			icon={HandCoins}
			title="Set up payouts"
			description="Machines can be listed once a payout wallet is set."
			actions={setUpAction}
		/>
	{:else if page.summary.isLoadingError}
		<FeedbackState
			variant="inline"
			tone="error"
			resource="earnings"
			retrying={page.summary.isFetching}
			onRetry={() => void page.summary.refetch()}
		/>
	{:else}
		{#if page.summary.isError}
			<RefreshNotice
				retrying={page.summary.isFetching}
				onRetry={page.summary.refetch}
			/>
		{/if}
		<EarningsStats
			summary={page.summary.data}
			wallet={page.wallet}
			showBlocked={page.showBlocked}
			manageReason={page.manageReason}
			onChangeWallet={page.openWalletChange}
			onWithdraw={page.openWithdraw}
		/>
	{/if}
	<PageSection title="History" actions={historyActions}>
		{#if page.view === EarningsView.Postings}
			<EarningsPostingsTable
				{postings}
				machineName={page.machineName}
				filtered={page.machineFilter !== null}
				onClearFilter={page.clearMachineFilter}
			/>
		{:else if page.view === EarningsView.Reductions}
			<EarningsReductionsTable
				reductions={page.reductions.data ?? []}
				isLoading={page.reductions.isLoading}
				isFetching={page.reductions.isFetching}
				errorMessage={page.reductions.isError
					? "Couldn't load reductions"
					: undefined}
				onRetry={() => void page.reductions.refetch()}
			/>
		{:else if page.view === EarningsView.Offsets}
			<EarningsOffsetsTable {offsets} />
		{:else}
			<PayoutHistoryTable {history} summary={page.summary.data} />
		{/if}
	</PageSection>
</PageColumn>
