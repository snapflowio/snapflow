<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type {
	HostEarningsSummary,
	HostEarningsWithdrawal,
} from '@snapflow/api-client';
import { renderSnippet } from '@tanstack/svelte-table';
import EmptyState from '#lib/components/feedback/empty-state.svelte';
import ResourceRowActions from '#lib/components/resource/resource-row-actions.svelte';
import ResourceRowContextMenu from '#lib/components/resource/resource-row-context-menu.svelte';
import {
	GROW_COLUMN,
	MONEY_COLUMN,
	TIME_COLUMN,
} from '#lib/components/resource/table/resource-columns.ts';
import ResourceDataTable from '#lib/components/resource/table/resource-data-table.svelte';
import {
	type ResourceColumnDefs,
	resourceColumnHelper,
} from '#lib/components/resource/table/resource-table-model.ts';
import AddressDisplay from '#lib/components/ui/address/address-display.svelte';
import Money from '#lib/components/ui/money.svelte';
import StatusLabel from '#lib/components/ui/status/status-label.svelte';
import Timestamp from '#lib/components/ui/timestamp.svelte';
import { payoutScheduleNote } from '#lib/features/earnings/lib/earnings-copy.ts';
import {
	statusLabelProps,
	WITHDRAWAL_SOURCE_STATUS,
} from '#lib/features/earnings/lib/earnings-status.ts';
import type { PayoutHistory } from '#lib/features/earnings/state/payout-history.svelte.ts';
import { countLabel, formatDate } from '#lib/utils/format.ts';
import History from '~icons/keyline-icons/history-two-tone';

interface PayoutHistoryProps {
	history: PayoutHistory;
	summary: HostEarningsSummary | undefined;
}

let { history, summary }: PayoutHistoryProps = $props();

const ADDRESS_COLUMN_PX = 160;

const column = resourceColumnHelper<HostEarningsWithdrawal>();

const columns: ResourceColumnDefs<HostEarningsWithdrawal> = [
	column.display({
		id: 'date',
		header: 'Date',
		meta: TIME_COLUMN,
		cell: ({ row }) => renderSnippet(dateCell, row.original),
	}),
	column.display({
		id: 'source',
		header: 'How',
		meta: GROW_COLUMN,
		cell: ({ row }) => renderSnippet(sourceCell, row.original),
	}),
	column.display({
		id: 'payout',
		header: 'Paid to',
		meta: { width: ADDRESS_COLUMN_PX, visibleFrom: 'lg' },
		cell: ({ row }) => renderSnippet(payoutCell, row.original),
	}),
	column.display({
		id: 'transaction',
		header: 'Transaction',
		meta: { width: ADDRESS_COLUMN_PX, visibleFrom: 'xl' },
		cell: ({ row }) => renderSnippet(transactionCell, row.original),
	}),
	column.display({
		id: 'fee',
		header: 'Relay fee',
		meta: { ...MONEY_COLUMN, visibleFrom: 'md' },
		cell: ({ row }) => renderSnippet(feeCell, row.original),
	}),
	column.display({
		id: 'amount',
		header: 'Amount',
		meta: { ...MONEY_COLUMN, compact: true },
		cell: ({ row }) => renderSnippet(amountCell, row.original),
	}),
	column.display({
		id: 'actions',
		header: 'Actions',
		meta: { variant: 'actions' },
		cell: ({ row }) => renderSnippet(actionsCell, row.original),
	}),
];
</script>

{#snippet dateCell(withdrawal: HostEarningsWithdrawal)}
	<Timestamp value={withdrawal.at} />
{/snippet}

{#snippet sourceCell(withdrawal: HostEarningsWithdrawal)}
	<StatusLabel
		{...statusLabelProps(WITHDRAWAL_SOURCE_STATUS[withdrawal.source])}
	/>
{/snippet}

{#snippet payoutCell(withdrawal: HostEarningsWithdrawal)}
	<AddressDisplay value={withdrawal.payoutAddress} />
{/snippet}

{#snippet transactionCell(withdrawal: HostEarningsWithdrawal)}
	<AddressDisplay kind="tx" value={withdrawal.transactionHash} />
{/snippet}

{#snippet feeCell(withdrawal: HostEarningsWithdrawal)}
	<Money
		microUsd={withdrawal.relayFeeMicroUsd}
		precise
		class="text-(--text-muted)"
	/>
{/snippet}

{#snippet amountCell(withdrawal: HostEarningsWithdrawal)}
	<Money microUsd={withdrawal.amountMicroUsd} class="text-(--text-primary)" />
{/snippet}

{#snippet actionsCell(withdrawal: HostEarningsWithdrawal)}
	<ResourceRowActions
		label={`Actions for the ${formatDate(withdrawal.at)} withdrawal`}
		actions={history.rowActions(withdrawal)}
	/>
{/snippet}

{#snippet empty()}
	<EmptyState icon={History} bordered={false} title="No withdrawals yet">
		<p>{payoutScheduleNote(summary)}</p>
	</EmptyState>
{/snippet}

<ResourceRowContextMenu actionsFor={history.actionsFor}>
	<ResourceDataTable
		caption="Withdrawals"
		footer={countLabel(
			history.withdrawals.length,
			'withdrawal',
			undefined,
			history.query.hasNextPage
		)}
		{columns}
		data={history.withdrawals}
		getRowId={(withdrawal) => withdrawal.id}
		rowLabel={(withdrawal) => WITHDRAWAL_SOURCE_STATUS[withdrawal.source].label}
		isLoading={history.query.isLoading}
		isFetching={history.query.isFetching && !history.query.isFetchingNextPage}
		errorMessage={history.query.isError
			? "Couldn't load withdrawals"
			: undefined}
		onRetry={() => void history.query.refetch()}
		{empty}
		rowContextMenu
		hasMore={history.query.hasNextPage}
		loadingMore={history.query.isFetchingNextPage}
		onLoadMore={() => void history.query.fetchNextPage()}
	/>
</ResourceRowContextMenu>
