<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { SanctionsHold } from '@snapflow/api-client';
import { renderSnippet } from '@tanstack/svelte-table';
import Resource from '#lib/components/resource/resource.svelte';
import ResourceRowActions from '#lib/components/resource/resource-row-actions.svelte';
import ResourceRowContextMenu from '#lib/components/resource/resource-row-context-menu.svelte';
import { renderResourceLabel } from '#lib/components/resource/table/resource-cell.ts';
import ResourceDataTable from '#lib/components/resource/table/resource-data-table.svelte';
import { resourceColumnHelper } from '#lib/components/resource/table/resource-table-model.ts';
import {
	addressCell,
	moneyCell,
	timestampCell,
} from '#lib/components/resource/table/rich-cells.ts';
import TableFooter from '#lib/components/resource/table/table-footer.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipModalConfirm from '#lib/components/ui/chip-modal/chip-modal-confirm.svelte';
import AdminTableEmpty from '#lib/features/admin/components/shared/admin-table-empty.svelte';
import AdminToolbar from '#lib/features/admin/components/shared/admin-toolbar.svelte';
import {
	GROW_COLUMN,
	MONEY_COLUMN,
	NAME_COLUMN,
	TIME_COLUMN,
} from '#lib/features/admin/lib/admin-columns.ts';
import { adminTableError } from '#lib/features/admin/lib/admin-load-error.ts';
import { SanctionsHoldsList } from '#lib/features/admin/state/sanctions-holds-list.svelte.ts';
import { countLabel } from '#lib/utils/format.ts';
import { formatMicroUsd } from '#lib/utils/usd.ts';

const list = new SanctionsHoldsList();

const column = resourceColumnHelper<SanctionsHold>();
const columns = [
	column.accessor('organizationName', {
		id: 'organization',
		header: 'Organization',
		meta: NAME_COLUMN,
		cell: ({ row }) =>
			renderResourceLabel({ label: row.original.organizationName }),
	}),
	column.accessor('payerAddress', {
		id: 'payer',
		header: 'Payer',
		meta: GROW_COLUMN,
		cell: ({ getValue }) => addressCell(getValue()),
	}),
	column.accessor('customerAddress', {
		id: 'wallet',
		header: 'Team wallet',
		meta: { ...GROW_COLUMN, visibleFrom: 'lg' },
		cell: ({ getValue }) => addressCell(getValue()),
	}),
	column.accessor((hold) => BigInt(hold.amountMicroUsd), {
		id: 'amount',
		header: 'Held',
		meta: MONEY_COLUMN,
		cell: ({ row }) => moneyCell(row.original.amountMicroUsd),
	}),
	column.accessor('createdAt', {
		id: 'held',
		header: 'Since',
		meta: { ...TIME_COLUMN, visibleFrom: 'lg' },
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

{#snippet actionsCell(hold: SanctionsHold)}
	<ResourceRowActions
		label={`${hold.organizationName} sanctions hold actions`}
		actions={list.holdActions(hold)}
	/>
{/snippet}

{#snippet emptyState()}
	<AdminTableEmpty
		message="No deposits are held"
		resource="sanctions holds"
		search={list.controls.search.value}
		onClear={list.controls.clearSearchAndFilters}
	/>
{/snippet}

<Resource>
	<AdminToolbar
		title="Sanctions holds"
		controls={list.controls}
		searchPlaceholder="Search holds"
	/>
	<ResourceRowContextMenu
		actionsFor={(rowId) => (rowId === null ? [] : list.holdRowActions(rowId))}
	>
		<ResourceDataTable
			caption="Deposits held for sanctions review"
			{columns}
			data={list.holds}
			getRowId={(hold) => hold.id}
			rowLabel={(hold) => hold.organizationName}
			sort={list.controls.sort}
			sortConfig={list.controls.sortConfig}
			isLoading={list.holdsQuery.isLoading}
			isFetching={list.holdsQuery.isRefetching}
			errorMessage={adminTableError(list.holdsQuery.error, 'sanctions holds')}
			empty={emptyState}
			onRetry={() => void list.holdsQuery.refetch()}
			rowContextMenu
		/>
	</ResourceRowContextMenu>
	<TableFooter label={countLabel(list.holds.length, 'hold')} />
</Resource>
<ChipModalConfirm
	bind:open={() => list.releasing !== null, list.setReleaseOpen}
	title="Release sanctions hold"
	text={[
		'Releasing lets ',
		{ text: list.releasing?.organizationName ?? 'the team', bold: true },
		' spend the ',
		{
			text: list.releasing ? formatMicroUsd(list.releasing.amountMicroUsd) : '',
			bold: true,
		},
		' deposited by a wallet on the sanctions list. Only release it after compliance review.',
	]}
	friction="acknowledge"
	pending={list.release.isPending}
	onsubmit={list.confirmRelease}
>
	{#snippet confirm(ready)}
		<Chip
			loading={list.release.isPending}
			type="submit"
			variant="primary"
			disabled={!ready || list.release.isPending}
		>
			Release
		</Chip>
	{/snippet}
</ChipModalConfirm>
