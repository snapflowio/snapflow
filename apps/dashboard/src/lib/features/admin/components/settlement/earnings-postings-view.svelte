<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { AdminEarningsPosting } from '@snapflow/api-client';
import { renderSnippet } from '@tanstack/svelte-table';
import ResourceStateBadge from '#lib/components/resource/resource-state-badge.svelte';
import {
	resourceNameCell,
	resourceTextCell,
} from '#lib/components/resource/table/resource-cells.ts';
import {
	COUNT_COLUMN,
	MONEY_COLUMN,
	NAME_COLUMN,
	STATUS_COLUMN,
	TIME_COLUMN,
} from '#lib/components/resource/table/resource-columns.ts';
import ResourceDataTable from '#lib/components/resource/table/resource-data-table.svelte';
import { resourceColumnHelper } from '#lib/components/resource/table/resource-table-model.ts';
import {
	moneyCell,
	timestampCell,
} from '#lib/components/resource/table/rich-cells.ts';
import SettlementLogEmpty from '#lib/features/admin/components/settlement/settlement-log-empty.svelte';
import AdminListPage from '#lib/features/admin/components/shared/admin-list-page.svelte';
import { adminTableError } from '#lib/features/admin/lib/admin-load-error.ts';
import { EarningsPostingsList } from '#lib/features/admin/state/settlement-lists.svelte.ts';
import { countLabel, formatCount } from '#lib/utils/format.ts';
import HandCoins from '~icons/keyline-icons/hand-coins-two-tone';

const list = new EarningsPostingsList();

const column = resourceColumnHelper<AdminEarningsPosting>();
const columns = [
	column.accessor('collectionRef', {
		id: 'posting',
		header: 'Collection',
		meta: NAME_COLUMN,
		cell: ({ row }) =>
			resourceNameCell({
				name: row.original.collectionRef,
				tile: { icon: HandCoins },
				secondary: row.original.id,
			}),
	}),
	column.accessor('status', {
		id: 'status',
		header: 'Status',
		meta: STATUS_COLUMN,
		cell: ({ row }) => renderSnippet(statusCell, row.original),
	}),
	column.accessor((posting) => BigInt(posting.totalMicroUsd), {
		id: 'total',
		header: 'Total',
		meta: MONEY_COLUMN,
		cell: ({ row }) => moneyCell(row.original.totalMicroUsd),
	}),
	column.accessor('itemCount', {
		id: 'items',
		header: 'Hosts',
		meta: { ...COUNT_COLUMN, visibleFrom: 'lg' },
		cell: ({ getValue }) =>
			resourceTextCell({ label: formatCount(getValue()) }),
	}),
	column.accessor('createdAt', {
		id: 'created',
		header: 'Created',
		meta: TIME_COLUMN,
		cell: ({ row }) => timestampCell(row.original.createdAt),
	}),
	column.accessor('postedAt', {
		id: 'posted',
		header: 'Posted',
		meta: { ...TIME_COLUMN, visibleFrom: 'lg' },
		cell: ({ row }) => timestampCell(row.original.postedAt),
	}),
];
</script>

{#snippet statusCell(posting: AdminEarningsPosting)}
	<ResourceStateBadge state={posting.status} />
{/snippet}

{#snippet emptyState()}
	<SettlementLogEmpty
		message="No earnings postings yet"
		resource="earnings postings"
		controls={list.controls}
		hasOlder={list.postingsQuery.hasNextPage}
		loadingOlder={list.postingsQuery.isFetchingNextPage}
		onLoadOlder={list.loadOlder}
	/>
{/snippet}

<AdminListPage
	title="Earnings postings"
	controls={list.controls}
	searchPlaceholder="Search by collection or transaction"
>
	<ResourceDataTable
		caption="Earnings postings"
		{columns}
		data={list.postings}
		getRowId={(posting) => posting.id}
		rowLabel={(posting) => posting.collectionRef}
		sort={list.controls.sort}
		sortConfig={list.controls.sortConfig}
		sortedByServer
		isLoading={list.postingsQuery.isLoading}
		isFetching={list.postingsQuery.isRefetching}
		errorMessage={adminTableError(
			list.postingsQuery.error,
			'earnings postings'
		)}
		empty={emptyState}
		footer={countLabel(
			list.postings.length,
			'earnings posting',
			undefined,
			list.postingsQuery.hasNextPage
		)}
		onRetry={() => void list.postingsQuery.refetch()}
		hasMore={list.postingsQuery.hasNextPage}
		loadingMore={list.postingsQuery.isFetchingNextPage}
		onLoadMore={list.loadOlder}
	/>
</AdminListPage>
