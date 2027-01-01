<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { AdminEarningsReduction } from '@snapflow/api-client';
import { renderSnippet } from '@tanstack/svelte-table';
import ResourceDetailsPanel from '#lib/components/resource/resource-details-panel.svelte';
import ResourceListEmpty from '#lib/components/resource/resource-list-empty.svelte';
import ResourceRowActions from '#lib/components/resource/resource-row-actions.svelte';
import ResourceRowContextMenu from '#lib/components/resource/resource-row-context-menu.svelte';
import ResourceStateBadge from '#lib/components/resource/resource-state-badge.svelte';
import {
	emptyCell,
	resourceNameCell,
	resourceTextCell,
} from '#lib/components/resource/table/resource-cells.ts';
import {
	LABEL_COLUMN,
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
import EarningsReductionDetails from '#lib/features/admin/components/settlement/earnings-reduction-details.svelte';
import AdminListPage from '#lib/features/admin/components/shared/admin-list-page.svelte';
import { adminTableError } from '#lib/features/admin/lib/admin-load-error.ts';
import {
	REDUCTION_REASON_LABEL,
	REDUCTION_STATUS_LABEL,
	REDUCTION_STATUS_STATE,
} from '#lib/features/admin/lib/lists/earnings-reductions-list.ts';
import { EarningsReductionsList } from '#lib/features/admin/state/earnings-reductions-list.svelte.ts';
import { countLabel } from '#lib/utils/format.ts';
import CircleMinus from '~icons/keyline-icons/circle-minus-two-tone';

const list = new EarningsReductionsList();

const column = resourceColumnHelper<AdminEarningsReduction>();
const columns = [
	column.accessor('hostOrganizationName', {
		id: 'organization',
		header: 'Host organization',
		meta: NAME_COLUMN,
		cell: ({ row }) =>
			resourceNameCell({
				name: row.original.hostOrganizationName,
				tile: { icon: CircleMinus },
				secondary: REDUCTION_REASON_LABEL[row.original.reason],
			}),
	}),
	column.accessor('machineName', {
		id: 'machine',
		header: 'Machine',
		meta: { ...LABEL_COLUMN, visibleFrom: 'lg' },
		cell: ({ getValue }) => {
			const machine = getValue();
			return machine ? resourceTextCell({ label: machine }) : emptyCell();
		},
	}),
	column.accessor('status', {
		id: 'status',
		header: 'Status',
		meta: STATUS_COLUMN,
		cell: ({ row }) => renderSnippet(statusCell, row.original),
	}),
	column.accessor((reduction) => BigInt(reduction.requestedMicroUsd), {
		id: 'requested',
		header: 'Requested',
		meta: MONEY_COLUMN,
		cell: ({ row }) => moneyCell(row.original.requestedMicroUsd),
	}),
	column.accessor('reducedMicroUsd', {
		id: 'taken',
		header: 'Taken',
		meta: MONEY_COLUMN,
		cell: ({ getValue }) => {
			const taken = getValue();
			return taken === null ? emptyCell() : moneyCell(taken);
		},
	}),
	column.accessor((reduction) => BigInt(reduction.offsetMicroUsd), {
		id: 'carried',
		header: 'Carried over',
		meta: { ...MONEY_COLUMN, visibleFrom: 'lg' },
		cell: ({ row }) => moneyCell(row.original.offsetMicroUsd),
	}),
	column.accessor('createdByEmail', {
		id: 'createdBy',
		header: 'Created by',
		meta: { ...LABEL_COLUMN, visibleFrom: 'xl' },
		cell: ({ getValue }) => {
			const email = getValue();
			return email ? resourceTextCell({ label: email }) : emptyCell();
		},
	}),
	column.accessor('createdAt', {
		id: 'created',
		header: 'Created',
		meta: TIME_COLUMN,
		cell: ({ row }) => timestampCell(row.original.createdAt),
	}),
	column.display({
		id: 'actions',
		header: 'Actions',
		meta: { variant: 'actions' },
		cell: ({ row }) => renderSnippet(actionsCell, row.original),
	}),
];
</script>

{#snippet statusCell(reduction: AdminEarningsReduction)}
	<ResourceStateBadge
		state={REDUCTION_STATUS_STATE[reduction.status]}
		label={REDUCTION_STATUS_LABEL[reduction.status]}
	/>
{/snippet}

{#snippet actionsCell(reduction: AdminEarningsReduction)}
	<ResourceRowActions
		label={`Reduction ${reduction.id} actions`}
		actions={list.reductionActions(reduction)}
	/>
{/snippet}

{#snippet emptyState()}
	<ResourceListEmpty
		message="No earnings reductions yet"
		resource="earnings reductions"
		search={list.controls.search.value}
		filterCount={list.controls.filterCount}
		filters={list.controls.filterTags}
		onClear={list.controls.clearSearchAndFilters}
	/>
{/snippet}

{#snippet panelActions()}
	{#if list.panel.row}
		{const reduction = $derived(list.panel.row)}
		<ResourceRowActions
			label={`Reduction ${reduction.id} actions`}
			actions={list.reductionActions(reduction)}
		/>
	{/if}
{/snippet}

{#snippet detailsPanel()}
	<ResourceDetailsPanel
		open={list.panel.row !== null}
		title="Earnings reduction"
		resourceId={list.panel.row?.id}
		resourceIdLabel="Copy reduction ID"
		onClose={list.panel.close}
		onPrevious={list.panel.previous}
		onNext={list.panel.next}
		actions={panelActions}
	>
		{#if list.panel.row}
			<EarningsReductionDetails reduction={list.panel.row} />
		{/if}
	</ResourceDetailsPanel>
{/snippet}

<AdminListPage
	title="Earnings reductions"
	controls={list.controls}
	searchPlaceholder="Search by organization, machine, host key, case or refund"
	create={list.create}
>
	<ResourceRowContextMenu
		actionsFor={(rowId) =>
			rowId === null ? [] : list.reductionRowActions(rowId)}
	>
		<ResourceDataTable
			caption="Earnings reductions"
			{columns}
			data={list.reductions}
			getRowId={(reduction) => reduction.id}
			rowLabel={(reduction) => reduction.hostOrganizationName}
			sort={list.controls.sort}
			sortConfig={list.controls.sortConfig}
			sortedByServer
			selectedRowId={list.panel.openId}
			isLoading={list.reductionsQuery.isLoading}
			isFetching={list.reductionsQuery.isRefetching}
			errorMessage={adminTableError(
				list.reductionsQuery.error,
				'earnings reductions'
			)}
			empty={emptyState}
			footer={countLabel(
				list.reductions.length,
				'reduction',
				undefined,
				list.reductionsQuery.hasNextPage
			)}
			onRetry={() => void list.reductionsQuery.refetch()}
			onRowClick={list.panel.open}
			rowContextMenu
			hasMore={list.reductionsQuery.hasNextPage}
			loadingMore={list.reductionsQuery.isFetchingNextPage}
			onLoadMore={list.loadOlder}
			overlay={detailsPanel}
		/>
	</ResourceRowContextMenu>
</AdminListPage>
