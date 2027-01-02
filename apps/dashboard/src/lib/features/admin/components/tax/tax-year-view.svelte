<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { TaxYearRecipient } from '@snapflow/api-client';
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
	LABEL_COLUMN,
	MONEY_COLUMN,
	NAME_COLUMN,
	STATUS_COLUMN,
} from '#lib/components/resource/table/resource-columns.ts';
import ResourceDataTable from '#lib/components/resource/table/resource-data-table.svelte';
import { resourceColumnHelper } from '#lib/components/resource/table/resource-table-model.ts';
import { moneyCell } from '#lib/components/resource/table/rich-cells.ts';
import Badge from '#lib/components/ui/badge.svelte';
import ChipDropdown from '#lib/components/ui/chip/chip-dropdown.svelte';
import AdminListPage from '#lib/features/admin/components/shared/admin-list-page.svelte';
import { adminTableError } from '#lib/features/admin/lib/admin-load-error.ts';
import {
	INFORMATION_RETURN_LABEL,
	TAX_COPY_DELIVERY_LABEL,
	TAX_FILING_STATUS_LABEL,
	TAX_FILING_STATUS_STATE,
	taxCopyDelivery,
	taxRecipientName,
} from '#lib/features/admin/lib/lists/tax-year-list.ts';
import { TaxYearList } from '#lib/features/admin/state/tax-year-list.svelte.ts';
import { countLabel } from '#lib/utils/format.ts';
import Landmark from '~icons/keyline-icons/landmark-two-tone';

const OPEN_STATE = 'pending';
const OPEN_LABEL = 'Year open';
const NEWER_FORM_LABEL = 'Newer tax form';
const TIN_ON_FILE_LABEL = 'On file';
const TIN_MISSING_LABEL = 'Missing';

const list = new TaxYearList();

const column = resourceColumnHelper<TaxYearRecipient>();
const columns = [
	column.accessor(taxRecipientName, {
		id: 'name',
		header: 'Recipient',
		meta: NAME_COLUMN,
		cell: ({ row }) =>
			resourceNameCell({
				name: taxRecipientName(row.original),
				tile: { icon: Landmark },
				secondary: row.original.organizationId,
			}),
	}),
	column.accessor('reportableMicroUsd', {
		id: 'amount',
		header: 'Reportable',
		meta: MONEY_COLUMN,
		cell: ({ getValue }) => moneyCell(getValue()),
	}),
	column.accessor('informationReturn', {
		id: 'kind',
		header: 'Return',
		meta: LABEL_COLUMN,
		cell: ({ getValue }) =>
			resourceTextCell({ label: INFORMATION_RETURN_LABEL[getValue()] }),
	}),
	column.accessor('filingStatus', {
		id: 'status',
		header: 'Filing',
		meta: STATUS_COLUMN,
		cell: ({ row }) => renderSnippet(filingCell, row.original),
	}),
	column.accessor('filingReference', {
		id: 'reference',
		header: 'IRIS receipt',
		meta: { ...LABEL_COLUMN, visibleFrom: 'lg' },
		cell: ({ getValue }) => {
			const reference = getValue();
			return reference ? resourceTextCell({ label: reference }) : emptyCell();
		},
	}),
	column.accessor('tinOnFile', {
		id: 'tin',
		header: 'Taxpayer ID',
		meta: { ...LABEL_COLUMN, visibleFrom: 'xl' },
		cell: ({ getValue }) =>
			resourceTextCell({
				label: getValue() ? TIN_ON_FILE_LABEL : TIN_MISSING_LABEL,
			}),
	}),
	column.accessor(taxCopyDelivery, {
		id: 'delivery',
		header: 'Recipient copy',
		meta: { ...LABEL_COLUMN, visibleFrom: 'xl' },
		cell: ({ getValue }) =>
			resourceTextCell({ label: TAX_COPY_DELIVERY_LABEL[getValue()] }),
	}),
	column.display({
		id: 'actions',
		header: 'Actions',
		meta: { variant: 'actions' },
		cell: ({ row }) => renderSnippet(actionsCell, row.original),
	}),
];
</script>

{#snippet filingCell(recipient: TaxYearRecipient)}
	{#if recipient.closed}
		<ResourceStateBadge
			state={TAX_FILING_STATUS_STATE[recipient.filingStatus]}
			label={TAX_FILING_STATUS_LABEL[recipient.filingStatus]}
		/>
	{:else}
		<ResourceStateBadge state={OPEN_STATE} label={OPEN_LABEL} />
	{/if}
	{#if recipient.newerForm}
		<Badge size="sm" variant="warning">{NEWER_FORM_LABEL}</Badge>
	{/if}
{/snippet}

{#snippet actionsCell(recipient: TaxYearRecipient)}
	<ResourceRowActions
		label={`${taxRecipientName(recipient)} actions`}
		actions={list.recipientActions(recipient)}
	/>
{/snippet}

{#snippet yearPicker()}
	<ChipDropdown
		size="compact"
		aria-label="Tax year"
		options={list.yearOptions}
		value={String(list.year)}
		onChange={list.chooseYear}
	/>
{/snippet}

{#snippet emptyState()}
	<ResourceListEmpty
		message={`No reportable hosts for ${list.year}`}
		resource="recipients"
		search={list.controls.search.value}
		filterCount={list.controls.filterCount}
		filters={list.controls.filterTags}
		onClear={list.controls.clearSearchAndFilters}
	/>
{/snippet}

<AdminListPage
	title="Tax years"
	controls={list.controls}
	searchPlaceholder="Search by name, organization or receipt"
	trailing={yearPicker}
	actions={list.headerActions}
>
	<ResourceRowContextMenu
		actionsFor={(rowId) =>
			rowId === null ? [] : list.recipientRowActions(rowId)}
	>
		<ResourceDataTable
			caption={`Reportable hosts for ${list.year}`}
			{columns}
			data={list.recipients}
			getRowId={(recipient) => recipient.organizationId}
			rowLabel={taxRecipientName}
			sort={list.controls.sort}
			sortConfig={list.controls.sortConfig}
			sortedByServer
			isLoading={list.yearQuery.isLoading}
			isFetching={list.yearQuery.isRefetching}
			errorMessage={adminTableError(list.yearQuery.error, 'the tax year')}
			empty={emptyState}
			footer={`${countLabel(list.recipients.length, 'recipient')} · ${list.closed ? 'Year closed' : 'Year open'}`}
			onRetry={() => void list.yearQuery.refetch()}
			rowContextMenu
		/>
	</ResourceRowContextMenu>
</AdminListPage>
