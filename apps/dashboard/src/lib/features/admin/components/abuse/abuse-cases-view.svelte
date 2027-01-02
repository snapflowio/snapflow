<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { AbuseCaseListItem } from '@snapflow/api-client';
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
	NAME_COLUMN,
	STATUS_COLUMN,
	TIME_COLUMN,
	WIDE_COLUMN,
} from '#lib/components/resource/table/resource-columns.ts';
import ResourceDataTable from '#lib/components/resource/table/resource-data-table.svelte';
import { resourceColumnHelper } from '#lib/components/resource/table/resource-table-model.ts';
import { timestampCell } from '#lib/components/resource/table/rich-cells.ts';
import IconButton from '#lib/components/ui/icon-button.svelte';
import AdminListPage from '#lib/features/admin/components/shared/admin-list-page.svelte';
import { adminTableError } from '#lib/features/admin/lib/admin-load-error.ts';
import {
	ABUSE_CASE_OWNER_LABEL,
	abuseCaseOwner,
	findingsSummary,
	isOpenCase,
} from '#lib/features/admin/lib/lists/abuse-cases-list.ts';
import { AbuseCasesList } from '#lib/features/admin/state/abuse-cases-list.svelte.ts';
import { countLabel } from '#lib/utils/format.ts';
import CircleCheck from '~icons/keyline-icons/circle-check-two-tone';
import ShieldAlert from '~icons/keyline-icons/shield-alert-two-tone';
import AbuseCaseDetails from './abuse-case-details.svelte';
import AbuseCaseReview from './abuse-case-review.svelte';

const list = new AbuseCasesList();

const column = resourceColumnHelper<AbuseCaseListItem>();
const columns = [
	column.accessor('ownerId', {
		id: 'workload',
		header: 'Workload',
		meta: NAME_COLUMN,
		cell: ({ row }) =>
			resourceNameCell({
				name: row.original.ownerId,
				tile: { icon: ShieldAlert },
				secondary: `${ABUSE_CASE_OWNER_LABEL[row.original.ownerKind]} · ${row.original.organizationId}`,
			}),
	}),
	column.accessor('status', {
		id: 'status',
		header: 'Status',
		meta: STATUS_COLUMN,
		cell: ({ row }) => renderSnippet(statusCell, row.original),
	}),
	column.accessor(findingsSummary, {
		id: 'findings',
		header: 'Signals',
		meta: WIDE_COLUMN,
		cell: ({ getValue }) => resourceTextCell({ label: getValue() }),
	}),
	column.accessor('appealPendingSince', {
		id: 'appeal',
		header: 'Appeal filed',
		meta: { ...TIME_COLUMN, visibleFrom: 'lg' },
		cell: ({ row }) => timestampCell(row.original.appealPendingSince),
	}),
	column.accessor('firstSeenAt', {
		id: 'firstSeen',
		header: 'First seen',
		meta: { ...TIME_COLUMN, visibleFrom: 'xl' },
		cell: ({ row }) => timestampCell(row.original.firstSeenAt),
	}),
	column.accessor('lastSeenAt', {
		id: 'lastSeen',
		header: 'Last seen',
		meta: TIME_COLUMN,
		cell: ({ row }) => timestampCell(row.original.lastSeenAt),
	}),
	column.display({
		id: 'actions',
		header: 'Actions',
		meta: { variant: 'actions' },
		cell: ({ row }) => renderSnippet(actionsCell, row.original),
	}),
];
</script>

{#snippet statusCell(abuseCase: AbuseCaseListItem)}
	<ResourceStateBadge state={abuseCase.status} />
{/snippet}

{#snippet actionsCell(abuseCase: AbuseCaseListItem)}
	<ResourceRowActions
		label={`Abuse case ${abuseCase.id} actions`}
		actions={list.caseActions(abuseCase)}
	/>
{/snippet}

{#snippet emptyState()}
	<ResourceListEmpty
		message="No abuse cases yet"
		resource="abuse cases"
		search={list.controls.search.value}
		filterCount={list.controls.filterCount}
		filters={list.controls.filterTags}
		onClear={list.controls.clearSearchAndFilters}
	/>
{/snippet}

{#snippet panelActions()}
	{#if list.panel.row && isOpenCase(list.panel.row)}
		{const abuseCase = $derived(list.panel.row)}
		<IconButton
			variant="ghost"
			label="Resolve case"
			icon={CircleCheck}
			onclick={() => list.resolve(abuseCase)}
		/>
	{/if}
{/snippet}

{#snippet detailsPanel()}
	<ResourceDetailsPanel
		open={list.panel.row !== null}
		title="Abuse case"
		resourceId={list.panel.row?.id}
		resourceIdLabel="Copy case ID"
		onClose={list.panel.close}
		onPrevious={list.panel.previous}
		onNext={list.panel.next}
		actions={panelActions}
	>
		{#if list.panel.row}
			<AbuseCaseDetails abuseCase={list.panel.row} />
			<AbuseCaseReview abuseCase={list.panel.row} />
		{/if}
	</ResourceDetailsPanel>
{/snippet}

<AdminListPage
	title="Abuse cases"
	controls={list.controls}
	searchPlaceholder="Search abuse cases"
>
	<ResourceRowContextMenu
		actionsFor={(rowId) => (rowId === null ? [] : list.caseRowActions(rowId))}
	>
		<ResourceDataTable
			caption="Abuse cases"
			{columns}
			data={list.cases}
			getRowId={(abuseCase) => abuseCase.id}
			rowLabel={abuseCaseOwner}
			rowDimmed={(abuseCase) => !isOpenCase(abuseCase)}
			sort={list.controls.sort}
			sortConfig={list.controls.sortConfig}
			sortedByServer
			selectedRowId={list.panel.openId}
			isLoading={list.casesQuery.isLoading}
			isFetching={list.casesQuery.isRefetching}
			errorMessage={adminTableError(list.casesQuery.error, 'abuse cases')}
			empty={emptyState}
			footer={countLabel(list.cases.length, 'abuse case')}
			onRetry={() => void list.casesQuery.refetch()}
			onRowClick={list.panel.open}
			rowContextMenu
			overlay={detailsPanel}
		/>
	</ResourceRowContextMenu>
</AdminListPage>
