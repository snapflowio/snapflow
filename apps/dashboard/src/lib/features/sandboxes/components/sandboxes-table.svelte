<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import {
	type SandboxListItem,
	SandboxListSortField,
	WorkloadState,
} from '@snapflow/api-client';
import type {
	SandboxBulkAction,
	SandboxLifecycleAction,
} from '#lib/api/sandboxes/sandbox-lifecycle.ts';
import type { ResourceSortConfig } from '#lib/components/resource/resource-options.ts';
import type { ResourcePaginationConfig } from '#lib/components/resource/resource-pagination.ts';
import {
	STATUS_COLUMN,
	TIME_COLUMN,
} from '#lib/components/resource/table/resource-columns.ts';
import type { ResourceActionPermissions } from '#lib/features/organizations/lib/organization-permission.ts';

interface SandboxesTableProps {
	sandboxes: readonly SandboxListItem[];
	selectedRowIds?: string[];
	sortConfig?: ResourceSortConfig;
	isLoading: boolean;
	isFetching: boolean;
	isError: boolean;
	onRetry: () => void;
	permissions: ResourceActionPermissions;
	pagination: ResourcePaginationConfig;
	empty: Snippet;
	onCreate: () => void;
	onAction: (
		action: SandboxLifecycleAction,
		targets: readonly SandboxListItem[]
	) => void;
	onDelete: (targets: readonly SandboxListItem[]) => void;
	onChangeEnvironment?: (sandbox: SandboxListItem) => void;
	onOpenTerminal: (sandbox: SandboxListItem) => void;
}

const BULK_BAR_ACTIONS = [
	'start',
	'stop',
	'delete',
] as const satisfies readonly SandboxBulkAction[];

const DELETE_SHORTCUT = 'del';
const SNAPSHOT_TAIL_CHARACTERS = 8;
const SANDBOX_ID_PREVIEW_CHARACTERS = 8;
const COLUMN_WIDTH = { location: 184 } as const;
const NAME_COLUMN_GROW = 3;
const ENVIRONMENT_COLUMN_GROW = 2;
const SNAPSHOT_COLUMN_GROW = 2;
</script>

<script lang="ts">
import { renderSnippet } from '@tanstack/svelte-table';
import type { Snippet } from 'svelte';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import ResourceRowActions from '#lib/components/resource/resource-row-actions.svelte';
import ResourceRowContextMenu from '#lib/components/resource/resource-row-context-menu.svelte';
import {
	resourceNameCell,
	resourceTextCell,
} from '#lib/components/resource/table/resource-cells.ts';
import ResourceDataTable from '#lib/components/resource/table/resource-data-table.svelte';
import { QUICK_ACTION_COLUMN_PX } from '#lib/components/resource/table/resource-table.ts';
import {
	type ResourceColumnDefs,
	resourceColumnHelper,
} from '#lib/components/resource/table/resource-table-model.ts';
import { timestampCell } from '#lib/components/resource/table/rich-cells.ts';
import { copyWithToast } from '#lib/components/ui/clipboard/copy-with-toast.ts';
import CopyableText from '#lib/components/ui/clipboard/copyable-text.svelte';
import { formatLocation } from '#lib/features/locations/lib/location-format.ts';
import SandboxStateBadge from '#lib/features/sandboxes/components/sandbox-state-badge.svelte';
import { OUTSIDE_PROJECTS_LABEL } from '#lib/features/sandboxes/lib/sandbox-environment.ts';
import {
	canRunFromList,
	SANDBOX_ACTION_COPY,
	sandboxRowActions,
	sandboxSelectionActions,
	selectionActionLabel,
} from '#lib/features/sandboxes/lib/sandbox-list-actions.ts';
import { sandboxPaymentHold } from '#lib/features/sandboxes/lib/sandbox-payment-hold.ts';
import { sandboxHref } from '#lib/features/sandboxes/lib/sandbox-routes.ts';
import {
	canDeleteSandbox,
	canRunSandboxLifecycleAction,
	sandboxSourceLabel,
} from '#lib/features/sandboxes/lib/sandbox-state.ts';
import { pluralize } from '#lib/utils/text.ts';
import { goto, preloadData } from '$app/navigation';
import AppWindowTerminal from '~icons/keyline-icons/app-window-terminal-two-tone';
import CreditCard from '~icons/keyline-icons/credit-card-two-tone';
import Play from '~icons/keyline-icons/play-two-tone';
import Plus from '~icons/keyline-icons/plus-two-tone';
import Square from '~icons/keyline-icons/square-two-tone';

let {
	sandboxes,
	selectedRowIds = $bindable([]),
	sortConfig,
	isLoading,
	isFetching,
	isError,
	onRetry,
	permissions,
	pagination,
	empty,
	onCreate,
	onAction,
	onDelete,
	onChangeEnvironment,
	onOpenTerminal,
}: SandboxesTableProps = $props();

const selected = $derived(
	sandboxes.filter((sandbox) => selectedRowIds.includes(sandbox.id))
);
const counts: Record<SandboxBulkAction, number> = $derived({
	start: eligible(selected, 'start').length,
	pause: eligible(selected, 'pause').length,
	stop: eligible(selected, 'stop').length,
	archive: eligible(selected, 'archive').length,
	recover: eligible(selected, 'recover').length,
	delete: selected.filter(canDeleteSandbox).length,
});
const emptyContextActions: ResourceRowAction[] = $derived([
	{
		icon: Plus,
		label: 'New sandbox',
		onSelect: onCreate,
		disabled: !permissions.canWrite,
	},
]);
const bulkActions = $derived(
	BULK_BAR_ACTIONS.filter(
		(action) =>
			counts[action] > 0 &&
			(action === 'delete' ? permissions.canDelete : permissions.canWrite)
	).map((action) => ({
		id: action,
		label: selectionActionLabel(action, counts[action]),
		icon: SANDBOX_ACTION_COPY[action].icon,
		destructive: action === 'delete',
		shortcut: action === 'delete' ? DELETE_SHORTCUT : undefined,
		onSelect: () =>
			action === 'delete'
				? onDelete(selected.filter(canDeleteSandbox))
				: onAction(action, eligible(selected, action)),
	}))
);

const column = resourceColumnHelper<SandboxListItem>();
const columns: ResourceColumnDefs<SandboxListItem> = $derived([
	column.display({
		id: 'selection',
		header: 'Select',
		meta: { variant: 'selection' },
	}),
	column.accessor('name', {
		header: 'Name',
		meta: { grow: NAME_COLUMN_GROW },
		cell: ({ row }) =>
			resourceNameCell({
				name: row.original.name,
				href: sandboxHref(row.original.id),
				tile: { icon: AppWindowTerminal },
				secondary: row.original.id.slice(0, SANDBOX_ID_PREVIEW_CHARACTERS),
			}),
	}),
	column.accessor('state', {
		header: 'Status',
		meta: STATUS_COLUMN,
		cell: ({ row }) => renderSnippet(stateCell, row.original),
	}),
	column.accessor('project', {
		id: 'environment',
		header: 'Environment',
		meta: { grow: ENVIRONMENT_COLUMN_GROW, visibleFrom: 'md' },
		cell: ({ row: { original } }) =>
			resourceTextCell({
				label: original.project?.name ?? OUTSIDE_PROJECTS_LABEL,
				sublabel: original.environment?.name,
			}),
	}),
	column.accessor('snapshot', {
		header: 'Snapshot',
		meta: { grow: SNAPSHOT_COLUMN_GROW, visibleFrom: 'lg' },
		cell: ({ row }) => renderSnippet(snapshotCell, row.original),
	}),
	column.accessor('location', {
		header: 'Location',
		meta: { width: COLUMN_WIDTH.location, visibleFrom: '2xl' },
		cell: ({ getValue }) =>
			resourceTextCell({ label: formatLocation(getValue()) }),
	}),
	column.accessor('lastActivityAt', {
		id: SandboxListSortField.LastActivityAt,
		header: 'Last activity',
		meta: { ...TIME_COLUMN, visibleFrom: 'md' },
		cell: ({ row }) => timestampCell(row.original.lastActivityAt),
	}),
	column.display({
		id: 'actions',
		header: 'Actions',
		meta: { variant: 'actions', width: QUICK_ACTION_COLUMN_PX },
		cell: ({ row }) => renderSnippet(actionsCell, row.original),
	}),
]);

function eligible(
	targets: readonly SandboxListItem[],
	action: SandboxLifecycleAction
): SandboxListItem[] {
	return targets.filter((sandbox) => canRunFromList(sandbox, action));
}

function rowActions(sandbox: SandboxListItem): ResourceRowAction[] {
	const hold = sandboxPaymentHold(sandbox);
	const actions: ResourceRowAction[] = [
		{
			icon: AppWindowTerminal,
			label: 'Open terminal',
			visible: permissions.canWrite && sandbox.state === WorkloadState.Started,
			onSelect: () => onOpenTerminal(sandbox),
		},
		...sandboxRowActions(sandbox, permissions, {
			onAction: (action) => onAction(action, [sandbox]),
			onChangeEnvironment:
				onChangeEnvironment && (() => onChangeEnvironment(sandbox)),
			onCopyId: () => void copyWithToast(sandbox.id, 'sandbox ID'),
			onDelete: () => onDelete([sandbox]),
		}),
	];
	if (!hold) return actions;
	return [
		{
			icon: CreditCard,
			label: hold.fixLabel,
			onSelect: () => void goto(hold.fixHref),
		},
		...actions,
	];
}

function targetRow(rowId: string | null): void {
	if (rowId && !selectedRowIds.includes(rowId)) selectedRowIds = [rowId];
}

function contextActions(rowId: string | null): ResourceRowAction[] {
	const sandbox = sandboxes.find((candidate) => candidate.id === rowId);
	if (!sandbox) return emptyContextActions;
	if (selected.length > 1 && selectedRowIds.includes(sandbox.id)) {
		return sandboxSelectionActions(counts, permissions, {
			onAction: (action) => onAction(action, eligible(selected, action)),
			onDelete: () => onDelete(selected.filter(canDeleteSandbox)),
		});
	}
	return rowActions(sandbox);
}

function quickActions(sandbox: SandboxListItem): ResourceRowAction[] {
	if (!permissions.canWrite) return [];
	return [
		{
			icon: Play,
			label: 'Start',
			visible: canRunSandboxLifecycleAction(sandbox, 'start'),
			onSelect: () => onAction('start', [sandbox]),
		},
		{
			icon: Square,
			label: 'Stop',
			visible: canRunSandboxLifecycleAction(sandbox, 'stop'),
			onSelect: () => onAction('stop', [sandbox]),
		},
	];
}
</script>

{#snippet stateCell(sandbox: SandboxListItem)}
	<SandboxStateBadge {sandbox} />
{/snippet}

{#snippet snapshotCell(sandbox: SandboxListItem)}
	{#if sandbox.snapshot}
		<CopyableText
			value={sandbox.snapshot}
			label="Copy snapshot"
			tail={SNAPSHOT_TAIL_CHARACTERS}
		/>
	{:else}
		{sandboxSourceLabel(sandbox)}
	{/if}
{/snippet}

{#snippet actionsCell(sandbox: SandboxListItem)}
	<ResourceRowActions
		label={`Actions for ${sandbox.name}`}
		rowName={sandbox.name}
		actions={rowActions(sandbox)}
		quick={quickActions(sandbox)}
	/>
{/snippet}

<ResourceRowContextMenu actionsFor={contextActions} onTarget={targetRow}>
	<ResourceDataTable
		caption="Sandboxes"
		{columns}
		data={sandboxes}
		getRowId={(sandbox) => sandbox.id}
		{sortConfig}
		sortedByServer
		rowLabel={(sandbox) => sandbox.name}
		{isLoading}
		{isFetching}
		errorMessage={isError ? "Couldn't load sandboxes" : undefined}
		{onRetry}
		{pagination}
		footer={pluralize(sandboxes.length, 'sandbox', 'sandboxes')}
		{empty}
		selection={{
			selectedRowIds,
			onChange: (ids) => (selectedRowIds = ids),
		}}
		{bulkActions}
		onDeleteSelection={() => {
			if (permissions.canDelete && counts.delete > 0) {
				onDelete(selected.filter(canDeleteSandbox));
			}
		}}
		onRowClick={(sandboxId) => void goto(sandboxHref(sandboxId))}
		onRowHover={(sandboxId) => void preloadData(sandboxHref(sandboxId))}
		rowContextMenu
	/>
</ResourceRowContextMenu>
