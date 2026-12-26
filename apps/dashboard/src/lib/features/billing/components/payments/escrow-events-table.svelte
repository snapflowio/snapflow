<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { EscrowEvent } from '@snapflow/api-client';
import { renderSnippet } from '@tanstack/svelte-table';
import type { Snippet } from 'svelte';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import {
	MONEY_COLUMN,
	STATUS_COLUMN,
	TIME_COLUMN,
} from '#lib/components/resource/table/resource-columns.ts';
import { resourceColumnHelper } from '#lib/components/resource/table/resource-table-model.ts';
import {
	addressCell,
	timestampCell,
} from '#lib/components/resource/table/rich-cells.ts';

const column = resourceColumnHelper<EscrowEvent>();
const DESCRIPTION_COLUMN_GROW = 2;
const TRANSACTION_COLUMN_WIDTH = 184;

interface EscrowEventsTableProps {
	caption: string;
	events: readonly EscrowEvent[];
	errorMessage?: string;
	isLoading: boolean;
	isFetching?: boolean;
	onRetry: () => void;
	empty?: Snippet;
	emptyMessage?: string;
	hasMore?: boolean;
	loadingMore?: boolean;
	onLoadMore?: () => void;
	selectedRowId?: string | null;
	onRowClick?: (id: string) => void;
	rowActions?: (escrowEvent: EscrowEvent) => ResourceRowAction[];
}
</script>

<script lang="ts">
import ResourceRowActions from '#lib/components/resource/resource-row-actions.svelte';
import CellContent from '#lib/components/resource/table/cell-content.svelte';
import EmptyCell from '#lib/components/resource/table/empty-cell.svelte';
import ResourceDataTable from '#lib/components/resource/table/resource-data-table.svelte';
import Money from '#lib/components/ui/money.svelte';
import StatusBadge from '#lib/components/ui/status/status-badge.svelte';
import Timestamp from '#lib/components/ui/timestamp.svelte';
import {
	escrowEventDetail,
	escrowEventLabel,
	escrowEventReverted,
	escrowEventSigned,
	escrowEventSignedMicroUsd,
	escrowEventStatus,
} from '#lib/features/billing/lib/escrow/escrow-event.ts';
import { countLabel, formatDate } from '#lib/utils/format.ts';

let {
	caption,
	events,
	errorMessage,
	isLoading,
	isFetching = false,
	onRetry,
	empty,
	emptyMessage,
	hasMore,
	loadingMore,
	onLoadMore,
	selectedRowId = null,
	onRowClick,
	rowActions,
}: EscrowEventsTableProps = $props();

const columns = $derived([
	column.accessor('kind', {
		id: 'event',
		header: 'Description',
		meta: { grow: DESCRIPTION_COLUMN_GROW },
		cell: ({ row }) => renderSnippet(eventCell, row.original),
	}),
	column.accessor('blockTimestamp', {
		id: 'date',
		header: 'Date',
		meta: TIME_COLUMN,
		cell: ({ getValue }) => timestampCell(getValue()),
	}),
	column.display({
		id: 'status',
		header: 'Status',
		meta: STATUS_COLUMN,
		cell: ({ row }) => renderSnippet(statusCell, row.original),
	}),
	column.display({
		id: 'amount',
		header: 'Amount',
		meta: { ...MONEY_COLUMN, compact: true },
		cell: ({ row }) => renderSnippet(amountCell, row.original),
	}),
	column.accessor('transactionHash', {
		id: 'transaction',
		header: 'Transaction',
		meta: { width: TRANSACTION_COLUMN_WIDTH, visibleFrom: 'lg' },
		cell: ({ getValue }) => addressCell(getValue(), 'tx'),
	}),
	...(rowActions
		? [
				column.display({
					id: 'actions',
					header: 'Actions',
					meta: { variant: 'actions' },
					cell: ({ row }) => renderSnippet(actionsCell, row.original),
				}),
			]
		: []),
]);
</script>

{#snippet eventCell(escrowEvent: EscrowEvent)}
	<span class="flex min-w-0 flex-col">
		<CellContent
			label={escrowEventLabel(escrowEvent)}
			sublabel={escrowEventDetail(escrowEvent)}
		/>
		<span class="text-(--text-muted) text-xs sm:hidden">
			<Timestamp value={escrowEvent.blockTimestamp} />
		</span>
	</span>
{/snippet}

{#snippet statusCell(escrowEvent: EscrowEvent)}
	{const status = $derived(escrowEventStatus(escrowEvent))}
	<StatusBadge label={status.label} tone={status.tone} />
{/snippet}

{#snippet amountCell(escrowEvent: EscrowEvent)}
	{const amount = $derived(escrowEventSignedMicroUsd(escrowEvent))}
	{#if amount === null}
		<EmptyCell />
	{:else}
		<Money
			class="text-(--text-primary)"
			microUsd={amount}
			signed={escrowEventSigned(escrowEvent)}
			struck={escrowEventReverted(escrowEvent)}
		/>
	{/if}
{/snippet}

{#snippet actionsCell(escrowEvent: EscrowEvent)}
	{#if rowActions}
		<ResourceRowActions
			label={`Actions for ${escrowEventLabel(escrowEvent)}, ${formatDate(escrowEvent.blockTimestamp)}`}
			actions={rowActions(escrowEvent)}
		/>
	{/if}
{/snippet}

<ResourceDataTable
	{caption}
	{columns}
	data={events}
	getRowId={(escrowEvent) => escrowEvent.id}
	rowLabel={(escrowEvent) => escrowEventLabel(escrowEvent)}
	{selectedRowId}
	{onRowClick}
	{isLoading}
	{isFetching}
	{errorMessage}
	{emptyMessage}
	{empty}
	{onRetry}
	footer={countLabel(events.length, 'entry', 'entries', hasMore)}
	{hasMore}
	{loadingMore}
	{onLoadMore}
/>
