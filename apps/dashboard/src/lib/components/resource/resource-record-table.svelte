<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { RowData } from '@tanstack/svelte-table';
import type { IconComponent } from '#lib/components/icons/icon-component.ts';
import type { ResourceCreateAction } from './resource-header.svelte';
import type { ResourceSortConfig } from './resource-options.ts';
import type { ResourceRowAction } from './resource-row-action.ts';
import type { ResourceColumnDefs } from './table/resource-table-model.ts';

interface RecordQuery {
	data: unknown;
	isError: boolean;
	isFetching: boolean;
	refetch: () => unknown;
}

interface ResourceRecordTableProps<TData extends RowData> {
	resource: string;
	query: RecordQuery;
	columns: ResourceColumnDefs<TData>;
	records: readonly TData[];
	recordName: (record: TData) => string;
	rowActions?: (record: TData) => readonly ResourceRowAction[];
	rowDimmed?: (record: TData) => boolean;
	sortConfig?: ResourceSortConfig;
	footer: string;
	empty: { icon: IconComponent; message: string; description?: string };
	create?: ResourceCreateAction;
	search?: string;
	onClearSearch?: () => void;
	selectedId?: string | null;
	onOpen?: (id: string) => void;
}
</script>

<script lang="ts" generics="TData extends RowData & { id: string }">
import { renderSnippet } from '@tanstack/svelte-table';
import FeedbackState from '#lib/components/feedback/feedback-state.svelte';
import ResourceListEmpty from './resource-list-empty.svelte';
import ResourceRowActions from './resource-row-actions.svelte';
import ResourceRowContextMenu from './resource-row-context-menu.svelte';
import ResourceDataTable from './table/resource-data-table.svelte';
import { resourceColumnHelper } from './table/resource-table-model.ts';

let {
	resource,
	query,
	columns,
	records,
	recordName,
	rowActions,
	rowDimmed,
	sortConfig,
	footer,
	empty,
	create,
	search,
	onClearSearch,
	selectedId,
	onOpen,
}: ResourceRecordTableProps<TData> = $props();

const failed = $derived(query.isError && query.data === undefined);
const allColumns: ResourceColumnDefs<TData> = $derived([
	...columns,
	...(rowActions
		? [
				resourceColumnHelper<TData>().display({
					id: 'actions',
					header: 'Actions',
					meta: { variant: 'actions' },
					cell: ({ row }) => renderSnippet(actionsCell, row.original),
				}),
			]
		: []),
]);

function contextActions(rowId: string | null): readonly ResourceRowAction[] {
	const record = records.find(({ id }) => id === rowId);
	return record ? (rowActions?.(record) ?? []) : [];
}
</script>

{#snippet actionsCell(record: TData)}
	<ResourceRowActions
		label={`Actions for ${recordName(record)}`}
		actions={rowActions?.(record) ?? []}
	/>
{/snippet}

{#snippet emptyState()}
	<ResourceListEmpty
		{...empty}
		{create}
		{search}
		{resource}
		onClear={onClearSearch}
	/>
{/snippet}

{#if failed}
	<FeedbackState
		tone="error"
		{resource}
		retrying={query.isFetching}
		onRetry={() => void query.refetch()}
	/>
{/if}
{#if !failed || records.length > 0}
	<ResourceRowContextMenu actionsFor={contextActions}>
		<ResourceDataTable
			caption={resource}
			columns={allColumns}
			data={records}
			getRowId={({ id }) => id}
			rowLabel={recordName}
			{rowDimmed}
			{sortConfig}
			sortedByServer
			{footer}
			isLoading={!failed && query.data === undefined}
			isFetching={query.isFetching}
			errorMessage={query.isError && !failed
				? `Couldn't load ${resource}`
				: undefined}
			onRetry={() => void query.refetch()}
			empty={emptyState}
			selectedRowId={selectedId}
			onRowClick={onOpen}
			rowContextMenu
		/>
	</ResourceRowContextMenu>
{/if}
