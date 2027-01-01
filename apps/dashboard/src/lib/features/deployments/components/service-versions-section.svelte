<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Rollback } from '@snapflow/api-client';
import { TIME_COLUMN } from '#lib/components/resource/table/resource-columns.ts';

const COLUMN_WIDTH = { version: 136, copy: 128 } as const;
const IMAGE_SEPARATOR = ', ';

function imagesLabel({ images }: Rollback): string {
	return Object.values(images).join(IMAGE_SEPARATOR);
}
</script>

<script lang="ts">
import { createMutation, createQuery } from '@tanstack/svelte-query';
import { renderSnippet } from '@tanstack/svelte-table';
import {
	refetchWhileCopying,
	rollbackServiceMutationOptions,
	serviceRollbacksQueryOptions,
} from '#lib/api/deployments.ts';
import PageSection from '#lib/components/detail/page-section.svelte';
import EmptyState from '#lib/components/feedback/empty-state.svelte';
import ResourceRowActions from '#lib/components/resource/resource-row-actions.svelte';
import ResourceDataTable from '#lib/components/resource/table/resource-data-table.svelte';
import {
	type ResourceColumnDefs,
	resourceColumnHelper,
} from '#lib/components/resource/table/resource-table-model.ts';
import { timestampCell } from '#lib/components/resource/table/rich-cells.ts';
import Badge from '#lib/components/ui/badge.svelte';
import { confirm } from '#lib/components/ui/modal/confirm.ts';
import {
	ROLLBACK_COPY_BADGE,
	rollbackVersionCopy,
} from '#lib/features/deployments/lib/deployment-status.ts';
import History from '~icons/keyline-icons/history-two-tone';

let { serviceId }: { serviceId: string } = $props();

const query = createQuery(() => ({
	...serviceRollbacksQueryOptions(serviceId),
	refetchInterval: refetchWhileCopying,
}));
const rollback = createMutation(() => rollbackServiceMutationOptions());

const column = resourceColumnHelper<Rollback>();
const columns: ResourceColumnDefs<Rollback> = [
	column.accessor('version', {
		header: 'Version',
		meta: { width: COLUMN_WIDTH.version },
		cell: ({ row }) => renderSnippet(versionCell, row.original),
	}),
	column.accessor('images', {
		header: 'Image',
		meta: { grow: 1 },
		cell: ({ row }) => renderSnippet(imagesCell, row.original),
	}),
	column.accessor('state', {
		header: 'Image copy',
		meta: { width: COLUMN_WIDTH.copy, visibleFrom: 'md' },
		cell: ({ row }) => renderSnippet(copyCell, row.original),
	}),
	column.accessor('createdAt', {
		header: 'Created',
		meta: { ...TIME_COLUMN, visibleFrom: 'md' },
		cell: ({ getValue }) => timestampCell(getValue()),
	}),
	column.display({
		id: 'actions',
		header: 'Actions',
		meta: { variant: 'actions' },
		cell: ({ row }) => renderSnippet(actionsCell, row.original),
	}),
];

function requestRollback(version: Rollback): void {
	void confirm({
		...rollbackVersionCopy(version),
		action: () => rollback.mutateAsync(version),
	});
}
</script>

{#snippet versionCell({ version, live }: Rollback)}
	<span class="flex min-w-0 items-center gap-2">
		<span class="truncate">v{version}</span>
		{#if live}
			<Badge variant="success" size="sm">Live</Badge>
		{/if}
	</span>
{/snippet}

{#snippet copyCell({ state }: Rollback)}
	{const copy = $derived(ROLLBACK_COPY_BADGE[state])}
	<Badge variant={copy.variant} size="sm" tooltip={copy.info}>
		{copy.label}
	</Badge>
{/snippet}

{#snippet imagesCell(version: Rollback)}
	{const label = $derived(imagesLabel(version))}
	<span class="block min-w-0 truncate font-mono text-xs" title={label}>
		{label}
	</span>
{/snippet}

{#snippet actionsCell(version: Rollback)}
	<ResourceRowActions
		label={`Actions for version ${version.version}`}
		actions={[
			{
				icon: History,
				label: 'Rollback',
				visible: !version.live,
				onSelect: () => requestRollback(version),
			},
		]}
	/>
{/snippet}

{#snippet emptyState()}
	<EmptyState
		icon={History}
		title="No versions to roll back to"
		description="Each successful deployment is kept here while rollbacks are enabled."
		size="sm"
		bordered={false}
	/>
{/snippet}

<PageSection
	title="Available versions"
	description="A rollback starts an existing image. Nothing is built again."
>
	<ResourceDataTable
		caption="Available versions"
		{columns}
		data={query.data?.items ?? []}
		getRowId={(version) => version.id}
		rowLabel={(version) => `Version ${version.version}`}
		isLoading={query.isPending}
		errorMessage={query.isError ? "Couldn't load the versions" : undefined}
		onRetry={() => void query.refetch()}
		empty={emptyState}
	/>
</PageSection>
