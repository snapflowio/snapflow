<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { HostOffset } from '@snapflow/api-client';
import { renderSnippet } from '@tanstack/svelte-table';
import EmptyState from '#lib/components/feedback/empty-state.svelte';
import EmptyCell from '#lib/components/resource/table/empty-cell.svelte';
import {
	LABEL_COLUMN,
	MONEY_COLUMN,
	TIME_COLUMN,
} from '#lib/components/resource/table/resource-columns.ts';
import ResourceDataTable from '#lib/components/resource/table/resource-data-table.svelte';
import {
	type ResourceColumnDefs,
	resourceColumnHelper,
} from '#lib/components/resource/table/resource-table-model.ts';
import CopyableText from '#lib/components/ui/clipboard/copyable-text.svelte';
import Money from '#lib/components/ui/money.svelte';
import Timestamp from '#lib/components/ui/timestamp.svelte';
import { OFFSET_NOTE } from '#lib/features/earnings/lib/earnings-copy.ts';
import { REDUCTION_REASON_LABEL } from '#lib/features/earnings/lib/earnings-status.ts';
import type { EarningsOffsets } from '#lib/features/earnings/state/earnings-offsets.svelte.ts';
import { countLabel } from '#lib/utils/format.ts';
import ShieldCheck from '~icons/keyline-icons/shield-check-two-tone';

interface EarningsOffsetsTableProps {
	offsets: EarningsOffsets;
}

let { offsets }: EarningsOffsetsTableProps = $props();

const column = resourceColumnHelper<HostOffset>();

const columns: ResourceColumnDefs<HostOffset> = [
	column.display({
		id: 'date',
		header: 'Date',
		meta: TIME_COLUMN,
		cell: ({ row }) => renderSnippet(dateCell, row.original.createdAt),
	}),
	column.display({
		id: 'reason',
		header: 'Reason',
		meta: { grow: 1 },
		cell: ({ row }) => REDUCTION_REASON_LABEL[row.original.reason],
	}),
	column.display({
		id: 'refund',
		header: 'Customer refund',
		meta: { ...LABEL_COLUMN, visibleFrom: 'xl' },
		cell: ({ row }) => renderSnippet(refundCell, row.original),
	}),
	column.display({
		id: 'expires',
		header: 'Ends',
		meta: { ...TIME_COLUMN, visibleFrom: 'lg' },
		cell: ({ row }) => renderSnippet(dateCell, row.original.expiresAt),
	}),
	column.display({
		id: 'remaining',
		header: 'Still to take',
		meta: { ...MONEY_COLUMN, visibleFrom: 'md' },
		cell: ({ row }) =>
			renderSnippet(amountCell, row.original.remainingMicroUsd),
	}),
	column.display({
		id: 'amount',
		header: 'Amount',
		meta: { ...MONEY_COLUMN, compact: true },
		cell: ({ row }) => renderSnippet(amountCell, row.original.amountMicroUsd),
	}),
];
</script>

{#snippet dateCell(value: string)}
	<Timestamp {value} />
{/snippet}

{#snippet refundCell(offset: HostOffset)}
	{#if offset.customerRefundId}
		<CopyableText value={offset.customerRefundId} label="Copy refund ID" />
	{:else}
		<EmptyCell />
	{/if}
{/snippet}

{#snippet amountCell(microUsd: string)}
	<Money {microUsd} class="text-(--text-primary)" />
{/snippet}

{#snippet empty()}
	<EmptyState icon={ShieldCheck} bordered={false} title="Nothing carried over">
		<p>{OFFSET_NOTE}</p>
	</EmptyState>
{/snippet}

<ResourceDataTable
	caption="Amounts carried over to later postings"
	footer={countLabel(
		offsets.offsets.length,
		'entry',
		'entries',
		offsets.query.hasNextPage
	)}
	{columns}
	data={offsets.offsets}
	getRowId={(offset) => offset.id}
	rowLabel={(offset) => REDUCTION_REASON_LABEL[offset.reason]}
	isLoading={offsets.query.isLoading}
	isFetching={offsets.query.isFetching && !offsets.query.isFetchingNextPage}
	errorMessage={offsets.query.isError
		? "Couldn't load carried-over amounts"
		: undefined}
	onRetry={() => void offsets.query.refetch()}
	{empty}
	hasMore={offsets.query.hasNextPage}
	loadingMore={offsets.query.isFetchingNextPage}
	onLoadMore={() => void offsets.query.fetchNextPage()}
/>
