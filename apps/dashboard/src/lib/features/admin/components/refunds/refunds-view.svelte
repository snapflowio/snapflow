<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import ReceiptText from '@lucide/svelte/icons/receipt-text';
import type { CustomerRefund } from '@snapflow/api-client';
import { renderSnippet } from '@tanstack/svelte-table';
import ResourceDetailsPanel from '#lib/components/resource/resource-details-panel.svelte';
import ResourceListEmpty from '#lib/components/resource/resource-list-empty.svelte';
import ResourceRowActions from '#lib/components/resource/resource-row-actions.svelte';
import ResourceRowContextMenu from '#lib/components/resource/resource-row-context-menu.svelte';
import ResourceStateBadge from '#lib/components/resource/resource-state-badge.svelte';
import { resourceNameCell } from '#lib/components/resource/table/resource-cells.ts';
import {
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
import RefundDetails from '#lib/features/admin/components/refunds/refund-details.svelte';
import AdminListPage from '#lib/features/admin/components/shared/admin-list-page.svelte';
import { adminTableError } from '#lib/features/admin/lib/admin-load-error.ts';
import {
	REFUND_REASON_LABEL,
	REFUND_STATUS_LABEL,
} from '#lib/features/admin/lib/lists/refunds-list.ts';
import { RefundsList } from '#lib/features/admin/state/refunds-list.svelte.ts';
import { countLabel } from '#lib/utils/format.ts';

const list = new RefundsList();

const column = resourceColumnHelper<CustomerRefund>();
const columns = [
	column.accessor('organizationId', {
		id: 'organization',
		header: 'Organization',
		meta: NAME_COLUMN,
		cell: ({ row }) =>
			resourceNameCell({
				name: row.original.organizationId,
				tile: { icon: ReceiptText },
				secondary: REFUND_REASON_LABEL[row.original.reason],
			}),
	}),
	column.accessor('status', {
		id: 'status',
		header: 'Status',
		meta: STATUS_COLUMN,
		cell: ({ row }) => renderSnippet(statusCell, row.original),
	}),
	column.accessor((refund) => BigInt(refund.amountMicroUsd), {
		id: 'amount',
		header: 'Amount',
		meta: MONEY_COLUMN,
		cell: ({ row }) => moneyCell(row.original.amountMicroUsd),
	}),
	column.accessor((refund) => BigInt(refund.hostReductionMicroUsd), {
		id: 'host',
		header: 'From hosts',
		meta: { ...MONEY_COLUMN, visibleFrom: 'lg' },
		cell: ({ row }) => moneyCell(row.original.hostReductionMicroUsd),
	}),
	column.accessor((refund) => BigInt(refund.marginMicroUsd), {
		id: 'margin',
		header: 'From margin',
		meta: { ...MONEY_COLUMN, visibleFrom: 'lg' },
		cell: ({ row }) => moneyCell(row.original.marginMicroUsd),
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

{#snippet statusCell(refund: CustomerRefund)}
	<ResourceStateBadge
		state={refund.status}
		label={REFUND_STATUS_LABEL[refund.status]}
	/>
{/snippet}

{#snippet actionsCell(refund: CustomerRefund)}
	<ResourceRowActions
		label={`Refund ${refund.id} actions`}
		actions={list.refundActions(refund)}
	/>
{/snippet}

{#snippet emptyState()}
	<ResourceListEmpty
		message="No refunds yet"
		resource="refunds"
		search={list.controls.search.value}
		filterCount={list.controls.filterCount}
		filters={list.controls.filterTags}
		onClear={list.controls.clearSearchAndFilters}
	/>
{/snippet}

{#snippet panelActions()}
	{#if list.panel.row}
		{const refund = $derived(list.panel.row)}
		<ResourceRowActions
			label={`Refund ${refund.id} actions`}
			actions={list.refundActions(refund)}
		/>
	{/if}
{/snippet}

{#snippet detailsPanel()}
	<ResourceDetailsPanel
		open={list.panel.row !== null}
		title="Refund"
		resourceId={list.panel.row?.id}
		resourceIdLabel="Copy refund ID"
		onClose={list.panel.close}
		onPrevious={list.panel.previous}
		onNext={list.panel.next}
		actions={panelActions}
	>
		{#if list.panel.row}
			<RefundDetails refund={list.panel.row} />
		{/if}
	</ResourceDetailsPanel>
{/snippet}

<AdminListPage
	title="Refunds"
	controls={list.controls}
	searchPlaceholder="Search refunds"
	create={list.create}
>
	<ResourceRowContextMenu
		actionsFor={(rowId) => (rowId === null ? [] : list.refundRowActions(rowId))}
	>
		<ResourceDataTable
			caption="Refunds"
			{columns}
			data={list.refunds}
			getRowId={(refund) => refund.id}
			rowLabel={(refund) => refund.organizationId}
			sort={list.controls.sort}
			sortConfig={list.controls.sortConfig}
			sortedByServer
			selectedRowId={list.panel.openId}
			isLoading={list.refundsQuery.isLoading}
			isFetching={list.refundsQuery.isRefetching}
			errorMessage={adminTableError(list.refundsQuery.error, 'refunds')}
			empty={emptyState}
			footer={countLabel(list.refunds.length, 'refund')}
			onRetry={() => void list.refundsQuery.refetch()}
			onRowClick={list.panel.open}
			rowContextMenu
			overlay={detailsPanel}
		/>
	</ResourceRowContextMenu>
</AdminListPage>
