<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { AdminCollectionRun } from '@snapflow/api-client';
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
import SettlementMargin from '#lib/features/admin/components/settlement/settlement-margin.svelte';
import AdminListPage from '#lib/features/admin/components/shared/admin-list-page.svelte';
import { adminTableError } from '#lib/features/admin/lib/admin-load-error.ts';
import { CollectionRunsList } from '#lib/features/admin/state/settlement-lists.svelte.ts';
import { countLabel, formatCount } from '#lib/utils/format.ts';
import Landmark from '~icons/keyline-icons/landmark-two-tone';

const list = new CollectionRunsList();

const column = resourceColumnHelper<AdminCollectionRun>();
const columns = [
	column.accessor('id', {
		id: 'run',
		header: 'Run',
		meta: NAME_COLUMN,
		cell: ({ row }) =>
			resourceNameCell({
				name: row.original.id,
				tile: { icon: Landmark },
				secondary: countLabel(
					row.original.transactionIds.length,
					'transaction'
				),
			}),
	}),
	column.accessor('status', {
		id: 'status',
		header: 'Status',
		meta: STATUS_COLUMN,
		cell: ({ row }) => renderSnippet(statusCell, row.original),
	}),
	column.accessor((run) => BigInt(run.claimedMicroUsd), {
		id: 'claimed',
		header: 'Claimed',
		meta: MONEY_COLUMN,
		cell: ({ row }) => moneyCell(row.original.claimedMicroUsd),
	}),
	column.accessor('channelCount', {
		id: 'channels',
		header: 'Customers',
		meta: { ...COUNT_COLUMN, visibleFrom: 'lg' },
		cell: ({ getValue }) =>
			resourceTextCell({ label: formatCount(getValue()) }),
	}),
	column.accessor('startedAt', {
		id: 'started',
		header: 'Started',
		meta: TIME_COLUMN,
		cell: ({ row }) => timestampCell(row.original.startedAt),
	}),
	column.accessor('finishedAt', {
		id: 'finished',
		header: 'Finished',
		meta: { ...TIME_COLUMN, visibleFrom: 'lg' },
		cell: ({ row }) => timestampCell(row.original.finishedAt),
	}),
];
</script>

{#snippet statusCell(run: AdminCollectionRun)}
	<ResourceStateBadge state={run.status} />
{/snippet}

{#snippet emptyState()}
	<SettlementLogEmpty
		message="No collection runs yet"
		resource="collection runs"
		controls={list.controls}
		hasOlder={list.runsQuery.hasNextPage}
		loadingOlder={list.runsQuery.isFetchingNextPage}
		onLoadOlder={list.loadOlder}
	/>
{/snippet}

{#snippet margin()}
	<SettlementMargin />
{/snippet}

<AdminListPage
	title="Collections"
	trailing={margin}
	controls={list.controls}
	searchPlaceholder="Search by run or transaction"
>
	<ResourceDataTable
		caption="Collection runs"
		{columns}
		data={list.runs}
		getRowId={(run) => run.id}
		rowLabel={(run) => run.id}
		sort={list.controls.sort}
		sortConfig={list.controls.sortConfig}
		sortedByServer
		isLoading={list.runsQuery.isLoading}
		isFetching={list.runsQuery.isRefetching}
		errorMessage={adminTableError(list.runsQuery.error, 'collection runs')}
		empty={emptyState}
		footer={countLabel(
			list.runs.length,
			'collection run',
			undefined,
			list.runsQuery.hasNextPage
		)}
		onRetry={() => void list.runsQuery.refetch()}
		hasMore={list.runsQuery.hasNextPage}
		loadingMore={list.runsQuery.isFetchingNextPage}
		onLoadMore={list.loadOlder}
	/>
</AdminListPage>
