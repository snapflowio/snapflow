<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Snippet } from 'svelte';
import type { IconComponent } from '#lib/components/icons/icon-component.ts';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import type { ResourceColumnDefs } from '#lib/components/resource/table/resource-table-model.ts';
import type { ServicePage } from '#lib/features/services/lib/navigation/service-routes.ts';

interface RecordsQuery<TRecord> {
	readonly data: readonly TRecord[] | undefined;
	readonly isPending: boolean;
	readonly isError: boolean;
	refetch: () => unknown;
}

interface ServiceRecordsViewProps<TRecord extends { id: string }> {
	page: ServicePage;
	query: RecordsQuery<TRecord>;
	columns: ResourceColumnDefs<TRecord>;
	canWrite: boolean;
	canDelete?: boolean;
	onAdd: () => void;
	onEdit: (record: TRecord) => void;
	onDelete: (record: TRecord) => void;
	recordLabel: (record: TRecord) => string;
	addLabel: string;
	addDisabledReason?: string;
	icon: IconComponent;
	emptyTitle: string;
	emptyDescription: string;
	errorMessage: string;
	moreActions?: readonly ResourceRowAction[];
	rowActions?: (record: TRecord) => readonly ResourceRowAction[];
	openId?: string | null;
	onOpen?: (id: string) => void;
	notice?: Snippet;
	children?: Snippet;
}
</script>

<script lang="ts" generics="TRecord extends { id: string }">
import { renderSnippet } from '@tanstack/svelte-table';
import EmptyState from '#lib/components/feedback/empty-state.svelte';
import HeaderActionCluster from '#lib/components/page/header-action-cluster.svelte';
import ResourceRowActions from '#lib/components/resource/resource-row-actions.svelte';
import ResourceDataTable from '#lib/components/resource/table/resource-data-table.svelte';
import { QUICK_ACTION_COLUMN_PX } from '#lib/components/resource/table/resource-table.ts';
import { resourceColumnHelper } from '#lib/components/resource/table/resource-table-model.ts';
import ServicePageFrame from '#lib/features/services/components/service-page-frame.svelte';
import { servicePageLabel } from '#lib/features/services/lib/navigation/service-navigation.ts';
import Bin2 from '~icons/keyline-icons/bin-2-two-tone';
import Pen from '~icons/keyline-icons/pen-two-tone';
import Plus from '~icons/keyline-icons/plus-two-tone';

let {
	page,
	query,
	columns,
	canWrite,
	canDelete = canWrite,
	onAdd,
	onEdit,
	onDelete,
	recordLabel,
	addLabel,
	addDisabledReason,
	icon,
	emptyTitle,
	emptyDescription,
	errorMessage,
	moreActions = [],
	rowActions,
	openId,
	onOpen,
	notice,
	children,
}: ServiceRecordsViewProps<TRecord> = $props();

const column = resourceColumnHelper<TRecord>();
function recordActions(record: TRecord): ResourceRowAction[] {
	return [
		{
			icon: Pen,
			label: 'Edit',
			visible: canWrite,
			onSelect: () => onEdit(record),
		},
		{
			icon: Bin2,
			label: 'Delete',
			destructive: true,
			visible: canDelete,
			onSelect: () => onDelete(record),
		},
	];
}
const actionsColumn = $derived(
	column.display({
		id: 'actions',
		header: 'Actions',
		meta: { variant: 'actions', width: QUICK_ACTION_COLUMN_PX },
		cell: ({ row }) => renderSnippet(actionsCell, row.original),
	})
);
const allColumns = $derived<ResourceColumnDefs<TRecord>>(
	canWrite || canDelete || rowActions ? [...columns, actionsColumn] : columns
);
</script>

{#snippet actionsCell(record: TRecord)}
	<ResourceRowActions
		label={`Actions for ${recordLabel(record)}`}
		rowName={recordLabel(record)}
		quick={rowActions ? rowActions(record).slice(0, 1) : recordActions(record)}
		actions={rowActions
			? [...rowActions(record).slice(1), ...recordActions(record)]
			: []}
	/>
{/snippet}

{#snippet overflow()}
	<ResourceRowActions
		label={`${servicePageLabel(page)} actions`}
		{icon}
		actions={moreActions}
	/>
{/snippet}

{#snippet pageActions()}
	<HeaderActionCluster
		size="compact"
		leading={overflow}
		actions={[
			{
				id: 'add',
				label: addLabel,
				icon: Plus,
				visible: canWrite,
				disabled: addDisabledReason !== undefined,
				disabledReason: addDisabledReason,
				onSelect: onAdd,
			},
		]}
	/>
{/snippet}

{#snippet emptyState()}
	<EmptyState
		{icon}
		title={emptyTitle}
		description={emptyDescription}
		size="sm"
		bordered={false}
	/>
{/snippet}

<ServicePageFrame {page} actions={pageActions}>
	{@render notice?.()}
	<ResourceDataTable
		caption={servicePageLabel(page)}
		columns={allColumns}
		data={query.data ?? []}
		getRowId={(record) => record.id}
		rowLabel={recordLabel}
		isLoading={query.isPending}
		errorMessage={query.isError ? errorMessage : undefined}
		onRetry={() => void query.refetch()}
		empty={emptyState}
		selectedRowId={openId}
		onRowClick={onOpen}
	/>
	{@render children?.()}
</ServicePageFrame>
