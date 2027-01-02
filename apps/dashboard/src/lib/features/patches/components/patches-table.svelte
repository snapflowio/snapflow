<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ServicePatch } from '@snapflow/api-client';
import {
	BADGE_COLUMN,
	TIME_COLUMN,
} from '#lib/components/resource/table/resource-columns.ts';
import type { PatchesList } from '#lib/features/patches/state/patches-list.svelte.ts';

const COLUMN_WIDTH = { enabled: 96 } as const;

interface PatchesTableProps {
	list: PatchesList;
	onOpen: (patch: ServicePatch) => void;
	onDelete: (patch: ServicePatch) => void;
}
</script>

<script lang="ts">
import { SERVICE_PATCH_LIMITS } from '@snapflow/schemas/service/constants/service-patch.constants';
import { renderSnippet } from '@tanstack/svelte-table';
import EmptyState from '#lib/components/feedback/empty-state.svelte';
import ResourceRowActions from '#lib/components/resource/resource-row-actions.svelte';
import ResourceDataTable from '#lib/components/resource/table/resource-data-table.svelte';
import {
	type ResourceColumnDefs,
	resourceColumnHelper,
} from '#lib/components/resource/table/resource-table-model.ts';
import { timestampCell } from '#lib/components/resource/table/rich-cells.ts';
import OverflowText from '#lib/components/ui/overflow/overflow-text.svelte';
import Switch from '#lib/components/ui/switch.svelte';
import {
	PATCH_TYPE_LABEL,
	patchName,
} from '#lib/features/patches/lib/patch.ts';
import FileDiff from '~icons/keyline-icons/file-diff-two-tone';
import PatchTypeBadge from './patch-type-badge.svelte';

let { list, onOpen, onDelete }: PatchesTableProps = $props();

const column = resourceColumnHelper<ServicePatch>();
const actionsColumn = column.display({
	id: 'actions',
	header: 'Actions',
	meta: { variant: 'actions' },
	cell: ({ row }) => renderSnippet(actionsCell, row.original),
});
const dataColumns: ResourceColumnDefs<ServicePatch> = [
	column.accessor('filePath', {
		header: 'File',
		meta: { grow: 1 },
		cell: ({ row }) => renderSnippet(fileCell, row.original),
	}),
	column.accessor('type', {
		header: 'Type',
		meta: BADGE_COLUMN,
		cell: ({ row }) => renderSnippet(typeCell, row.original),
	}),
	column.accessor('enabled', {
		header: 'Enabled',
		meta: { width: COLUMN_WIDTH.enabled, compact: true },
		cell: ({ row }) => renderSnippet(enabledCell, row.original),
	}),
	column.accessor('updatedAt', {
		header: 'Last updated',
		meta: { ...TIME_COLUMN, visibleFrom: 'md' },
		cell: ({ getValue }) => timestampCell(getValue()),
	}),
];
const columns = $derived<ResourceColumnDefs<ServicePatch>>(
	list.canWrite ? [...dataColumns, actionsColumn] : dataColumns
);

function openRow(id: string): void {
	const patch = list.patches.find((candidate) => candidate.id === id);
	if (patch) onOpen(patch);
}
</script>

{#snippet fileCell(patch: ServicePatch)}
	<span class="flex min-w-0 flex-col">
		<OverflowText text={patch.filePath} class="font-mono text-xs" />
		<span class="text-(--text-muted) text-xs sm:hidden">
			{PATCH_TYPE_LABEL[patch.type]}
		</span>
	</span>
{/snippet}

{#snippet typeCell(patch: ServicePatch)}
	<PatchTypeBadge type={patch.type} />
{/snippet}

{#snippet enabledCell(patch: ServicePatch)}
	<Switch
		aria-label={`Apply the patch for ${patch.filePath}`}
		disabled={!list.canWrite || list.isToggling(patch)}
		bind:checked={
			() => list.isEnabled(patch),
			(enabled) => list.setEnabled(patch, enabled)
		}
	/>
{/snippet}

{#snippet actionsCell(patch: ServicePatch)}
	<ResourceRowActions
		label={`Actions for ${patch.filePath}`}
		actions={list.rowActions(patch, onOpen, onDelete)}
	/>
{/snippet}

{#snippet emptyState()}
	<EmptyState
		icon={FileDiff}
		title="No patches yet"
		description="A patch creates, replaces or deletes one file of your source before each build. Your repository stays as it is."
		size="sm"
		bordered={false}
	/>
{/snippet}

<ResourceDataTable
	caption="Patches"
	{columns}
	data={list.patches}
	getRowId={({ id }) => id}
	rowLabel={patchName}
	isLoading={list.query.isPending}
	errorMessage={list.query.isError ? "Couldn't load patches" : undefined}
	onRetry={() => void list.query.refetch()}
	empty={emptyState}
	footer={`${list.patches.length} of ${SERVICE_PATCH_LIMITS.MAXIMUM_PATCHES_PER_SERVICE} patches`}
	onRowClick={openRow}
/>
