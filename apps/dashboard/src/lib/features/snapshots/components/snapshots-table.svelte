<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Snapshot } from '@snapflow/api-client';
import type { Snippet } from 'svelte';
import type { ResourceBulkAction } from '#lib/components/resource/resource-bulk-action-bar.svelte';
import type { ResourceSortConfig } from '#lib/components/resource/resource-options.ts';
import type { ResourcePaginationConfig } from '#lib/components/resource/resource-pagination.ts';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import {
	STATUS_COLUMN,
	TIME_COLUMN,
} from '#lib/components/resource/table/resource-columns.ts';

const SYSTEM_LABEL = 'System';
const DECLARATIVE_LABEL = 'Declarative build';
const NAME_COLUMN_GROW = 2;
const COLUMN_WIDTH = {
	resources: 152,
	size: 104,
} as const;

interface SnapshotsTableProps {
	snapshots: readonly Snapshot[];
	isLoading: boolean;
	isError: boolean;
	onRetry: () => void;
	selectable: boolean;
	selectedRowIds?: string[];
	openSnapshotId: string | null;
	onOpen: (snapshotId: string) => void;
	rowActions: (snapshot: Snapshot) => readonly ResourceRowAction[];
	quickActions: (snapshot: Snapshot) => readonly ResourceRowAction[];
	bulkActions: readonly ResourceBulkAction[];
	onDeleteSelection?: (ids: string[]) => void;
	sortConfig: ResourceSortConfig;
	pagination: ResourcePaginationConfig;
	footer: string;
	empty: Snippet;
}
</script>

<script lang="ts">
import { renderSnippet } from '@tanstack/svelte-table';
import ResourceRowActions from '#lib/components/resource/resource-row-actions.svelte';
import ResourceStateBadge from '#lib/components/resource/resource-state-badge.svelte';
import NameCell from '#lib/components/resource/table/name-cell.svelte';
import { resourceTextCell } from '#lib/components/resource/table/resource-cells.ts';
import ResourceDataTable from '#lib/components/resource/table/resource-data-table.svelte';
import { QUICK_ACTION_COLUMN_PX } from '#lib/components/resource/table/resource-table.ts';
import {
	type ResourceColumnDefs,
	resourceColumnHelper,
} from '#lib/components/resource/table/resource-table-model.ts';
import { timestampCell } from '#lib/components/resource/table/rich-cells.ts';
import Badge from '#lib/components/ui/badge.svelte';
import { formatSnapshotSize } from '#lib/features/snapshots/lib/snapshots-list.ts';
import ImageIcon from '~icons/keyline-icons/image-two-tone';

let {
	snapshots,
	isLoading,
	isError,
	onRetry,
	selectable,
	selectedRowIds = $bindable([]),
	openSnapshotId,
	onOpen,
	rowActions,
	quickActions,
	bulkActions,
	onDeleteSelection,
	sortConfig,
	pagination,
	footer,
	empty,
}: SnapshotsTableProps = $props();

const column = resourceColumnHelper<Snapshot>();
const columns: ResourceColumnDefs<Snapshot> = $derived([
	...(selectable
		? [
				column.display({
					id: 'selection',
					header: 'Select',
					meta: { variant: 'selection' },
				}),
			]
		: []),
	column.accessor('name', {
		header: 'Name',
		meta: { grow: NAME_COLUMN_GROW },
		cell: ({ row }) => renderSnippet(nameCell, row.original),
	}),
	column.accessor('state', {
		header: 'Status',
		meta: STATUS_COLUMN,
		cell: ({ row }) => renderSnippet(stateCell, row.original),
	}),
	column.display({
		id: 'resources',
		header: 'Resources',
		meta: { width: COLUMN_WIDTH.resources, visibleFrom: 'xl' },
		cell: ({ row }) =>
			resourceTextCell({
				label: `${row.original.cpu} vCPU · ${row.original.mem} GiB`,
			}),
	}),
	column.accessor('size', {
		header: 'Size',
		meta: { width: COLUMN_WIDTH.size, visibleFrom: 'md' },
		cell: ({ getValue }) => {
			const size = getValue();
			return resourceTextCell({
				label: size === null ? null : formatSnapshotSize(size),
			});
		},
	}),
	column.accessor('createdAt', {
		id: 'created',
		header: 'Created',
		meta: { ...TIME_COLUMN, visibleFrom: 'md' },
		cell: ({ getValue }) => timestampCell(getValue()),
	}),
	column.display({
		id: 'actions',
		header: 'Actions',
		meta: { variant: 'actions', width: QUICK_ACTION_COLUMN_PX },
		cell: ({ row }) => renderSnippet(actionsCell, row.original),
	}),
]);

function imageCaption(snapshot: Snapshot): string | null {
	if (snapshot.imageName) {
		return snapshot.imageName === snapshot.name ? null : snapshot.imageName;
	}
	return snapshot.buildInfo ? DECLARATIVE_LABEL : null;
}
</script>

{#snippet nameCell(snapshot: Snapshot)}
	{#snippet systemBadge()}
		<Badge size="sm">{SYSTEM_LABEL}</Badge>
	{/snippet}
	<NameCell
		name={snapshot.name}
		tile={{ icon: ImageIcon }}
		secondary={imageCaption(snapshot)}
		badge={snapshot.general ? systemBadge : undefined}
	/>
{/snippet}

{#snippet stateCell(snapshot: Snapshot)}
	<ResourceStateBadge
		errorReason={snapshot.errorReason}
		state={snapshot.state}
	/>
{/snippet}

{#snippet actionsCell(snapshot: Snapshot)}
	<ResourceRowActions
		label={`Actions for ${snapshot.name}`}
		rowName={snapshot.name}
		actions={rowActions(snapshot)}
		quick={quickActions(snapshot)}
	/>
{/snippet}

<ResourceDataTable
	caption="Snapshots"
	{columns}
	data={snapshots}
	getRowId={(snapshot) => snapshot.id}
	rowLabel={(snapshot) => snapshot.name}
	{sortConfig}
	sortedByServer
	{pagination}
	{footer}
	{isLoading}
	errorMessage={isError ? "Couldn't load snapshots" : undefined}
	{onRetry}
	{empty}
	selectedRowId={openSnapshotId}
	onRowClick={onOpen}
	rowContextMenu
	selection={selectable
		? {
				selectedRowIds,
				onChange: (ids) => (selectedRowIds = ids),
				isRowSelectable: (snapshot) => !snapshot.general,
			}
		: undefined}
	{bulkActions}
	{onDeleteSelection}
/>
