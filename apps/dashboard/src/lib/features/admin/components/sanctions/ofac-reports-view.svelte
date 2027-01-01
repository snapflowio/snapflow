<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { OfacReport } from '@snapflow/api-client';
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
	NAME_COLUMN,
	STATUS_COLUMN,
	TIME_COLUMN,
} from '#lib/components/resource/table/resource-columns.ts';
import ResourceDataTable from '#lib/components/resource/table/resource-data-table.svelte';
import { resourceColumnHelper } from '#lib/components/resource/table/resource-table-model.ts';
import { timestampCell } from '#lib/components/resource/table/rich-cells.ts';
import OfacReportDetails from '#lib/features/admin/components/sanctions/ofac-report-details.svelte';
import AdminListPage from '#lib/features/admin/components/shared/admin-list-page.svelte';
import { adminTableError } from '#lib/features/admin/lib/admin-load-error.ts';
import {
	OFAC_REPORT_FILING_LABEL,
	OFAC_REPORT_KIND_LABEL,
	OfacReportFiling,
	ofacReportFiling,
	ofacReportOpen,
	ofacReportOverdue,
} from '#lib/features/admin/lib/lists/ofac-reports-list.ts';
import { OfacReportsList } from '#lib/features/admin/state/ofac-reports-list.svelte.ts';
import { countLabel } from '#lib/utils/format.ts';
import FileText from '~icons/keyline-icons/file-text-two-tone';

const OVERDUE_STATE = 'overdue';
const OVERDUE_LABEL = 'Overdue';
const NO_CASE_LABEL = 'No case';
const FILING_STATE = {
	[OfacReportFiling.Due]: 'pending',
	[OfacReportFiling.Filed]: 'resolved',
	[OfacReportFiling.Closed]: 'closed',
} as const satisfies Record<OfacReportFiling, string>;

const list = new OfacReportsList();

const column = resourceColumnHelper<OfacReport>();
const columns = [
	column.accessor((report) => OFAC_REPORT_KIND_LABEL[report.kind], {
		id: 'kind',
		header: 'Report',
		meta: NAME_COLUMN,
		cell: ({ row }) =>
			resourceNameCell({
				name: OFAC_REPORT_KIND_LABEL[row.original.kind],
				tile: { icon: FileText },
				secondary: row.original.caseId
					? `Case ${row.original.caseId}`
					: NO_CASE_LABEL,
			}),
	}),
	column.accessor(ofacReportFiling, {
		id: 'filing',
		header: 'Filing',
		meta: STATUS_COLUMN,
		cell: ({ row }) => renderSnippet(filingCell, row.original),
	}),
	column.accessor('dueAt', {
		id: 'due',
		header: 'Due',
		meta: TIME_COLUMN,
		cell: ({ row }) => timestampCell(row.original.dueAt),
	}),
	column.accessor('filedAt', {
		id: 'filed',
		header: 'Filed',
		meta: { ...TIME_COLUMN, visibleFrom: 'lg' },
		cell: ({ row }) => timestampCell(row.original.filedAt),
	}),
	column.accessor('orsReference', {
		id: 'reference',
		header: 'ORS reference',
		meta: { ...LABEL_COLUMN, visibleFrom: 'xl' },
		cell: ({ getValue }) => {
			const reference = getValue();
			return reference ? resourceTextCell({ label: reference }) : emptyCell();
		},
	}),
	column.accessor('createdAt', {
		id: 'created',
		header: 'Created',
		meta: { ...TIME_COLUMN, visibleFrom: 'xl' },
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

{#snippet filingCell(report: OfacReport)}
	{#if ofacReportOverdue(report, Date.now())}
		<ResourceStateBadge state={OVERDUE_STATE} label={OVERDUE_LABEL} />
	{:else}
		{const filing = $derived(ofacReportFiling(report))}
		<ResourceStateBadge
			state={FILING_STATE[filing]}
			label={OFAC_REPORT_FILING_LABEL[filing]}
		/>
	{/if}
{/snippet}

{#snippet actionsCell(report: OfacReport)}
	<ResourceRowActions
		label={`OFAC report ${report.id} actions`}
		actions={list.reportActions(report)}
	/>
{/snippet}

{#snippet emptyState()}
	<ResourceListEmpty
		message="No OFAC reports"
		resource="OFAC reports"
		search={list.controls.search.value}
		filterCount={list.controls.filterCount}
		filters={list.controls.filterTags}
		onClear={list.controls.clearSearchAndFilters}
	/>
{/snippet}

{#snippet panelActions()}
	{#if list.panel.row}
		{const report = $derived(list.panel.row)}
		<ResourceRowActions
			label={`OFAC report ${report.id} actions`}
			actions={list.reportActions(report)}
		/>
	{/if}
{/snippet}

{#snippet detailsPanel()}
	<ResourceDetailsPanel
		open={list.panel.row !== null}
		title="OFAC report"
		resourceId={list.panel.row?.id}
		resourceIdLabel="Copy report ID"
		onClose={list.panel.close}
		onPrevious={list.panel.previous}
		onNext={list.panel.next}
		actions={panelActions}
	>
		{#if list.panel.row}
			<OfacReportDetails report={list.panel.row} />
		{/if}
	</ResourceDetailsPanel>
{/snippet}

<AdminListPage
	title="OFAC reports"
	controls={list.controls}
	searchPlaceholder="Search by case or reference"
>
	<ResourceRowContextMenu
		actionsFor={(rowId) => (rowId === null ? [] : list.reportRowActions(rowId))}
	>
		<ResourceDataTable
			caption="OFAC reports"
			{columns}
			data={list.reports}
			getRowId={(report) => report.id}
			rowLabel={(report) => OFAC_REPORT_KIND_LABEL[report.kind]}
			rowDimmed={(report) => !ofacReportOpen(report)}
			sort={list.controls.sort}
			sortConfig={list.controls.sortConfig}
			sortedByServer
			selectedRowId={list.panel.openId}
			isLoading={list.reportsQuery.isLoading}
			isFetching={list.reportsQuery.isRefetching}
			errorMessage={adminTableError(list.reportsQuery.error, 'OFAC reports')}
			empty={emptyState}
			footer={countLabel(list.reports.length, 'report')}
			onRetry={() => void list.reportsQuery.refetch()}
			onRowClick={list.panel.open}
			rowContextMenu
			overlay={detailsPanel}
		/>
	</ResourceRowContextMenu>
</AdminListPage>
