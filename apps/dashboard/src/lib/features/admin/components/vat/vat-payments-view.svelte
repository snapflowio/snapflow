<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { ConsumptionTaxRemittance } from '@snapflow/api-client';
import { renderSnippet } from '@tanstack/svelte-table';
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
	GROW_COLUMN,
	LABEL_COLUMN,
	MONEY_COLUMN,
	NAME_COLUMN,
	STATUS_COLUMN,
	TIME_COLUMN,
} from '#lib/components/resource/table/resource-columns.ts';
import ResourceDataTable from '#lib/components/resource/table/resource-data-table.svelte';
import { resourceColumnHelper } from '#lib/components/resource/table/resource-table-model.ts';
import {
	copyableCell,
	moneyCell,
	timestampCell,
} from '#lib/components/resource/table/rich-cells.ts';
import Badge from '#lib/components/ui/badge.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipDropdown from '#lib/components/ui/chip/chip-dropdown.svelte';
import Money from '#lib/components/ui/money.svelte';
import AdminListPage from '#lib/features/admin/components/shared/admin-list-page.svelte';
import { adminTableError } from '#lib/features/admin/lib/admin-load-error.ts';
import {
	VAT_PAYMENT_BADGE_STATE,
	VAT_PAYMENT_STATE_LABEL,
	VatPaymentState,
	vatFilingLabel,
	vatPaymentSignedMicroUsd,
	vatPaymentState,
} from '#lib/features/admin/lib/lists/vat-payments-list.ts';
import { VatPaymentsList } from '#lib/features/admin/state/vat-payments-list.svelte.ts';
import { countLabel } from '#lib/utils/format.ts';
import FileText from '~icons/keyline-icons/file-text-two-tone';
import Landmark from '~icons/keyline-icons/landmark-two-tone';

const list = new VatPaymentsList();

const column = resourceColumnHelper<ConsumptionTaxRemittance>();
const columns = [
	column.accessor('paymentReference', {
		id: 'reference',
		header: 'Payment reference',
		meta: NAME_COLUMN,
		cell: ({ row }) =>
			resourceNameCell({
				name: row.original.paymentReference,
				tile: { icon: Landmark },
			}),
	}),
	column.accessor((payment) => BigInt(payment.amountMicroUsd), {
		id: 'amount',
		header: 'Amount',
		meta: MONEY_COLUMN,
		cell: ({ row }) => moneyCell(vatPaymentSignedMicroUsd(row.original)),
	}),
	column.accessor(vatPaymentState, {
		id: 'status',
		header: 'Status',
		meta: STATUS_COLUMN,
		cell: ({ row }) => renderSnippet(statusCell, row.original),
	}),
	column.accessor('note', {
		id: 'note',
		header: 'Note',
		meta: { ...GROW_COLUMN, visibleFrom: 'lg' },
		cell: ({ getValue }) => {
			const note = getValue();
			return note ? resourceTextCell({ label: note }) : emptyCell();
		},
	}),
	column.accessor('recordedByUserId', {
		id: 'recordedBy',
		header: 'Recorded by',
		meta: { ...LABEL_COLUMN, visibleFrom: 'xl' },
		cell: ({ getValue }) => copyableCell(getValue(), 'Copy user ID'),
	}),
	column.accessor('createdAt', {
		id: 'recorded',
		header: 'Recorded',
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

{#snippet statusCell(payment: ConsumptionTaxRemittance)}
	{@const state = vatPaymentState(payment)}
	<ResourceStateBadge
		state={VAT_PAYMENT_BADGE_STATE[state]}
		label={VAT_PAYMENT_STATE_LABEL[state]}
	/>
{/snippet}

{#snippet actionsCell(payment: ConsumptionTaxRemittance)}
	<ResourceRowActions
		label={`Payment ${payment.paymentReference} actions`}
		actions={list.paymentActions(payment)}
	/>
{/snippet}

{#snippet quarterControls()}
	<div class="flex flex-wrap items-center gap-x-4 gap-y-2">
		<Chip size="compact" leftIcon={FileText} onclick={list.openReturn}>
			{list.quarterQuery.data?.filedAt === null ? 'File return' : 'View return'}
		</Chip>
		<ChipDropdown
			size="compact"
			aria-label="VAT quarter"
			options={list.quarterOptions}
			value={list.quarter.value}
			onChange={list.chooseQuarter}
		/>
	</div>
{/snippet}

{#snippet emptyState()}
	<ResourceListEmpty
		message={`No VAT payments recorded for ${list.quarter.label}`}
		resource="payments"
		search={list.controls.search.value}
		filterCount={list.controls.filterCount}
		filters={list.controls.filterTags}
		onClear={list.controls.clearSearchAndFilters}
	/>
{/snippet}

<AdminListPage
	title="VAT payments"
	controls={list.controls}
	searchPlaceholder="Search by reference or note"
	trailing={quarterControls}
	create={list.create}
>
	{#if list.quarterQuery.data}
		{const totals = $derived(list.quarterQuery.data)}
		<div class="mb-4 flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1">
			<Badge variant={totals.filedAt ? 'success' : 'warning'} size="sm">
				{vatFilingLabel(totals.filedAt)}
			</Badge>
			<dl
				class="flex flex-wrap items-center gap-x-4 gap-y-1 text-(--text-muted) text-xs"
			>
				<div class="flex items-center gap-x-1.5">
					<dt>Still owed</dt>
					<dd class="text-(--text-primary)">
						<Money microUsd={totals.outstandingMicroUsd} />
					</dd>
				</div>
				<div class="flex items-center gap-x-1.5">
					<dt>Declared</dt>
					<dd><Money microUsd={totals.chargedMicroUsd} /></dd>
				</div>
				<div class="flex items-center gap-x-1.5">
					<dt>Paid</dt>
					<dd><Money microUsd={totals.remittedMicroUsd} /></dd>
				</div>
				<div class="flex items-center gap-x-1.5">
					<dt>Owed over all quarters</dt>
					<dd><Money microUsd={totals.openLiabilityMicroUsd} /></dd>
				</div>
			</dl>
		</div>
	{/if}
	<ResourceRowContextMenu
		actionsFor={(rowId) =>
			rowId === null ? [] : list.paymentRowActions(rowId)}
	>
		<ResourceDataTable
			caption={`VAT payments for ${list.quarter.label}`}
			{columns}
			data={list.payments}
			getRowId={(payment) => payment.id}
			rowLabel={(payment) => payment.paymentReference}
			rowDimmed={(payment) =>
				vatPaymentState(payment) !== VatPaymentState.Recorded}
			sort={list.controls.sort}
			sortConfig={list.controls.sortConfig}
			sortedByServer
			isLoading={list.quarterQuery.isLoading}
			isFetching={list.quarterQuery.isRefetching}
			errorMessage={adminTableError(list.quarterQuery.error, 'the VAT quarter')}
			empty={emptyState}
			footer={countLabel(list.payments.length, 'payment')}
			onRetry={() => void list.quarterQuery.refetch()}
			rowContextMenu
		/>
	</ResourceRowContextMenu>
</AdminListPage>
