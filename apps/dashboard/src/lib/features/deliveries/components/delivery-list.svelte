<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Snippet } from 'svelte';
import {
	STATUS_COLUMN,
	TIME_COLUMN,
} from '#lib/components/resource/table/resource-columns.ts';
import type { DeliveryRecord } from '#lib/features/deliveries/lib/delivery-display.ts';

const RESPONSE_COLUMN_WIDTH = 112;

interface DeliveryListProps<TDelivery extends DeliveryRecord> {
	query: Pick<
		CreateInfiniteQueryResult,
		| 'isPending'
		| 'isFetching'
		| 'isError'
		| 'hasNextPage'
		| 'isFetchingNextPage'
		| 'fetchNextPage'
		| 'refetch'
	>;
	deliveries: readonly TDelivery[];
	eventLabel: (delivery: TDelivery) => string;
	selectedId: string | null;
	onSelect: (id: string) => void;
	empty: Snippet;
}
</script>

<script lang="ts" generics="TDelivery extends DeliveryRecord">
import type { CreateInfiniteQueryResult } from '@tanstack/svelte-query';
import { renderSnippet } from '@tanstack/svelte-table';
import { resourceTextCell } from '#lib/components/resource/table/resource-cells.ts';
import ResourceDataTable from '#lib/components/resource/table/resource-data-table.svelte';
import {
	type ResourceColumnDefs,
	resourceColumnHelper,
} from '#lib/components/resource/table/resource-table-model.ts';
import { timestampCell } from '#lib/components/resource/table/rich-cells.ts';
import StatusBadge from '#lib/components/ui/status/status-badge.svelte';
import {
	deliveryStatusDisplay,
	responseCodeLabel,
} from '#lib/features/deliveries/lib/delivery-display.ts';
import { countLabel } from '#lib/utils/format.ts';

let {
	query,
	deliveries,
	eventLabel,
	selectedId,
	onSelect,
	empty,
}: DeliveryListProps<TDelivery> = $props();

const column = resourceColumnHelper<TDelivery>();
const columns: ResourceColumnDefs<TDelivery> = [
	column.display({
		id: 'time',
		header: 'Time',
		meta: TIME_COLUMN,
		cell: ({ row }) => timestampCell(row.original.createdAt),
	}),
	column.display({
		id: 'event',
		header: 'Event',
		meta: { grow: 1 },
		cell: ({ row }) => resourceTextCell({ label: eventLabel(row.original) }),
	}),
	column.display({
		id: 'status',
		header: 'Status',
		meta: STATUS_COLUMN,
		cell: ({ row }) => renderSnippet(statusCell, row.original),
	}),
	column.display({
		id: 'response',
		header: 'Response',
		meta: { width: RESPONSE_COLUMN_WIDTH, align: 'end', visibleFrom: 'md' },
		cell: ({ row }) => renderSnippet(responseCell, row.original),
	}),
];
</script>

{#snippet statusCell(delivery: DeliveryRecord)}
	{const status = $derived(deliveryStatusDisplay(delivery))}
	<StatusBadge label={status.label} tone={status.tone} live={status.live} />
{/snippet}

{#snippet responseCell(delivery: DeliveryRecord)}
	<span class="font-mono text-(--text-secondary) text-xs">
		{responseCodeLabel(delivery.lastResponseStatus)}
	</span>
{/snippet}

<ResourceDataTable
	caption="Deliveries"
	{columns}
	data={deliveries}
	getRowId={(delivery) => delivery.id}
	rowLabel={eventLabel}
	selectedRowId={selectedId}
	onRowClick={onSelect}
	isLoading={query.isPending}
	isFetching={query.isFetching}
	errorMessage={query.isError ? "Couldn't load deliveries" : undefined}
	onRetry={() => void query.refetch()}
	{empty}
	footer={countLabel(
		deliveries.length,
		'delivery',
		'deliveries',
		query.hasNextPage
	)}
	hasMore={query.hasNextPage}
	loadingMore={query.isFetchingNextPage}
	onLoadMore={() => void query.fetchNextPage()}
/>
