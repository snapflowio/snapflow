<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { SanctionsCase } from '@snapflow/api-client';
import { renderSnippet } from '@tanstack/svelte-table';
import ResourceDetailsPanel from '#lib/components/resource/resource-details-panel.svelte';
import ResourceListEmpty from '#lib/components/resource/resource-list-empty.svelte';
import ResourceRowActions from '#lib/components/resource/resource-row-actions.svelte';
import ResourceRowContextMenu from '#lib/components/resource/resource-row-context-menu.svelte';
import ResourceStateBadge from '#lib/components/resource/resource-state-badge.svelte';
import {
	resourceNameCell,
	resourceTextCell,
} from '#lib/components/resource/table/resource-cells.ts';
import {
	LABEL_COLUMN,
	NAME_COLUMN,
	STATUS_COLUMN,
	TIME_COLUMN,
	WIDE_COLUMN,
} from '#lib/components/resource/table/resource-columns.ts';
import ResourceDataTable from '#lib/components/resource/table/resource-data-table.svelte';
import { resourceColumnHelper } from '#lib/components/resource/table/resource-table-model.ts';
import { timestampCell } from '#lib/components/resource/table/rich-cells.ts';
import SanctionsCaseDetails from '#lib/features/admin/components/sanctions/sanctions-case-details.svelte';
import AdminListPage from '#lib/features/admin/components/shared/admin-list-page.svelte';
import { adminTableError } from '#lib/features/admin/lib/admin-load-error.ts';
import {
	isOpenSanctionsCase,
	sanctionsCaseOrganization,
	sanctionsCaseScreenedName,
	sanctionsSourcesSummary,
} from '#lib/features/admin/lib/lists/sanctions-cases-list.ts';
import {
	SANCTIONS_CASE_SIDE_LABEL,
	SANCTIONS_CASE_STATUS_LABEL,
	SANCTIONS_CASE_STRENGTH_LABEL,
	sanctionsSubjectLabel,
} from '#lib/features/admin/lib/sanctions-labels.ts';
import { SanctionsCasesList } from '#lib/features/admin/state/sanctions-cases-list.svelte.ts';
import { countLabel } from '#lib/utils/format.ts';
import Scale from '~icons/keyline-icons/scale-two-tone';

const list = new SanctionsCasesList();

const column = resourceColumnHelper<SanctionsCase>();
const columns = [
	column.accessor(sanctionsCaseOrganization, {
		id: 'organization',
		header: 'Organization',
		meta: NAME_COLUMN,
		cell: ({ row }) =>
			resourceNameCell({
				name: sanctionsCaseOrganization(row.original),
				tile: { icon: Scale },
				secondary: `${SANCTIONS_CASE_SIDE_LABEL[row.original.side]} · ${SANCTIONS_CASE_STRENGTH_LABEL[row.original.strength]}`,
			}),
	}),
	column.accessor('status', {
		id: 'status',
		header: 'Status',
		meta: STATUS_COLUMN,
		cell: ({ row }) => renderSnippet(statusCell, row.original),
	}),
	column.accessor(sanctionsSourcesSummary, {
		id: 'lists',
		header: 'Lists',
		meta: { ...LABEL_COLUMN, visibleFrom: 'lg' },
		cell: ({ getValue }) => resourceTextCell({ label: getValue() }),
	}),
	column.accessor(
		(sanctionsCase) =>
			sanctionsCaseScreenedName(sanctionsCase) ?? sanctionsCase.subjectId,
		{
			id: 'subject',
			header: 'Screened',
			meta: { ...WIDE_COLUMN, visibleFrom: 'xl' },
			cell: ({ row, getValue }) =>
				resourceTextCell({
					label: `${getValue()} (${sanctionsSubjectLabel(row.original.subjectType)})`,
				}),
		}
	),
	column.accessor('openedAt', {
		id: 'opened',
		header: 'Opened',
		meta: { ...TIME_COLUMN, visibleFrom: 'lg' },
		cell: ({ row }) => timestampCell(row.original.openedAt),
	}),
	column.accessor('reviewDueAt', {
		id: 'reviewDue',
		header: 'Review due',
		meta: TIME_COLUMN,
		cell: ({ row }) => timestampCell(row.original.reviewDueAt),
	}),
	column.display({
		id: 'actions',
		header: 'Actions',
		meta: { variant: 'actions' },
		cell: ({ row }) => renderSnippet(actionsCell, row.original),
	}),
];
</script>

{#snippet statusCell(sanctionsCase: SanctionsCase)}
	<ResourceStateBadge
		state={sanctionsCase.status}
		label={SANCTIONS_CASE_STATUS_LABEL[sanctionsCase.status]}
	/>
{/snippet}

{#snippet actionsCell(sanctionsCase: SanctionsCase)}
	<ResourceRowActions
		label={`Sanctions case ${sanctionsCase.id} actions`}
		actions={list.caseActions(sanctionsCase)}
	/>
{/snippet}

{#snippet emptyState()}
	<ResourceListEmpty
		message="No sanctions cases"
		resource="sanctions cases"
		search={list.controls.search.value}
		filterCount={list.controls.filterCount}
		filters={list.controls.filterTags}
		onClear={list.controls.clearSearchAndFilters}
	/>
{/snippet}

{#snippet panelActions()}
	{#if list.panel.row}
		{const sanctionsCase = $derived(list.panel.row)}
		<ResourceRowActions
			label={`Sanctions case ${sanctionsCase.id} actions`}
			actions={list.caseActions(sanctionsCase)}
		/>
	{/if}
{/snippet}

{#snippet detailsPanel()}
	<ResourceDetailsPanel
		open={list.panel.row !== null}
		title="Sanctions case"
		resourceId={list.panel.row?.id}
		resourceIdLabel="Copy case ID"
		onClose={list.panel.close}
		onPrevious={list.panel.previous}
		onNext={list.panel.next}
		actions={panelActions}
	>
		{#if list.panel.row}
			{#key list.panel.row.id}
				<SanctionsCaseDetails
					sanctionsCase={list.panel.row}
					onRejectAppeal={list.rejectAppeal}
				/>
			{/key}
		{/if}
	</ResourceDetailsPanel>
{/snippet}

<AdminListPage
	title="Sanctions cases"
	controls={list.controls}
	searchPlaceholder="Search by organization, screened name, listed name or entry"
>
	<ResourceRowContextMenu
		actionsFor={(rowId) => (rowId === null ? [] : list.caseRowActions(rowId))}
	>
		<ResourceDataTable
			caption="Sanctions cases"
			{columns}
			data={list.cases}
			getRowId={(sanctionsCase) => sanctionsCase.id}
			rowLabel={sanctionsCaseOrganization}
			rowDimmed={(sanctionsCase) => !isOpenSanctionsCase(sanctionsCase)}
			sort={list.controls.sort}
			sortConfig={list.controls.sortConfig}
			sortedByServer
			selectedRowId={list.panel.openId}
			isLoading={list.casesQuery.isLoading}
			isFetching={list.casesQuery.isRefetching}
			errorMessage={adminTableError(list.casesQuery.error, 'sanctions cases')}
			empty={emptyState}
			footer={countLabel(list.cases.length, 'sanctions case')}
			onRetry={() => void list.casesQuery.refetch()}
			onRowClick={list.panel.open}
			rowContextMenu
			overlay={detailsPanel}
		/>
	</ResourceRowContextMenu>
</AdminListPage>
