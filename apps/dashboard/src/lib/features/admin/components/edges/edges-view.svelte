<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { Edge } from '@snapflow/api-client';
import { renderSnippet } from '@tanstack/svelte-table';
import Connections from '#lib/components/icons/connections.svelte';
import ResourceListEmpty from '#lib/components/resource/resource-list-empty.svelte';
import ResourceRowActions from '#lib/components/resource/resource-row-actions.svelte';
import ResourceRowContextMenu from '#lib/components/resource/resource-row-context-menu.svelte';
import ResourceStateBadge from '#lib/components/resource/resource-state-badge.svelte';
import {
	resourceNameCell,
	resourceTextCell,
} from '#lib/components/resource/table/resource-cells.ts';
import {
	GROW_COLUMN,
	NAME_COLUMN,
	STATUS_COLUMN,
	TIME_COLUMN,
} from '#lib/components/resource/table/resource-columns.ts';
import ResourceDataTable from '#lib/components/resource/table/resource-data-table.svelte';
import { resourceColumnHelper } from '#lib/components/resource/table/resource-table-model.ts';
import { timestampCell } from '#lib/components/resource/table/rich-cells.ts';
import AdminListPage from '#lib/features/admin/components/shared/admin-list-page.svelte';
import { adminTableError } from '#lib/features/admin/lib/admin-load-error.ts';
import { NEVER_HEARTBEAT_LABEL } from '#lib/features/admin/lib/lists/edges-list.ts';
import { EdgesList } from '#lib/features/admin/state/edges-list.svelte.ts';
import { countLabel } from '#lib/utils/format.ts';

const list = new EdgesList();

const column = resourceColumnHelper<Edge>();
const columns = [
	column.accessor('name', {
		id: 'name',
		header: 'Name',
		meta: NAME_COLUMN,
		cell: ({ row }) =>
			resourceNameCell({
				name: row.original.name,
				tile: { icon: Connections },
				secondary: row.original.publicHost,
			}),
	}),
	column.accessor('status', {
		id: 'status',
		header: 'Status',
		meta: STATUS_COLUMN,
		cell: ({ row }) => renderSnippet(statusCell, row.original),
	}),
	column.accessor((edge) => edge.supportedProtocols.join(', '), {
		id: 'protocols',
		header: 'Protocols',
		meta: GROW_COLUMN,
		cell: ({ getValue }) => resourceTextCell({ label: getValue() }),
	}),
	column.accessor((edge) => edge.lastHeartbeatAt ?? '', {
		id: 'heartbeat',
		header: 'Last heartbeat',
		meta: TIME_COLUMN,
		cell: ({ row }) =>
			timestampCell(row.original.lastHeartbeatAt, NEVER_HEARTBEAT_LABEL),
	}),
	column.display({
		id: 'actions',
		header: 'Actions',
		meta: { variant: 'actions' },
		cell: ({ row }) => renderSnippet(actionsCell, row.original),
	}),
];
</script>

{#snippet statusCell(edge: Edge)}
	<ResourceStateBadge state={edge.status} />
{/snippet}

{#snippet actionsCell(edge: Edge)}
	<ResourceRowActions
		label={`${edge.name} actions`}
		actions={list.edgeActions(edge)}
	/>
{/snippet}

{#snippet emptyState()}
	<ResourceListEmpty
		message="No edges yet"
		resource="edges"
		search={list.controls.search.value}
		filterCount={list.controls.filterCount}
		filters={list.controls.filterTags}
		onClear={list.controls.clearSearchAndFilters}
	/>
{/snippet}

<AdminListPage
	title="Edges"
	controls={list.controls}
	searchPlaceholder="Search edges"
	create={{ label: 'New edge', onSelect: list.create }}
>
	<ResourceRowContextMenu
		actionsFor={(rowId) => (rowId === null ? [] : list.edgeRowActions(rowId))}
	>
		<ResourceDataTable
			caption="Edges"
			{columns}
			data={list.edges}
			getRowId={(edge) => edge.id}
			rowLabel={(edge) => edge.name}
			sort={list.controls.sort}
			sortConfig={list.controls.sortConfig}
			isLoading={list.edgesQuery.isLoading}
			isFetching={list.edgesQuery.isRefetching}
			errorMessage={adminTableError(list.edgesQuery.error, 'edges')}
			empty={emptyState}
			footer={countLabel(list.edges.length, 'edge')}
			onRetry={() => void list.edgesQuery.refetch()}
			rowContextMenu
		/>
	</ResourceRowContextMenu>
</AdminListPage>
