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
import type { ResourceSortConfig } from '#lib/components/resource/resource-options.ts';
import type { ResourcePaginationConfig } from '#lib/components/resource/resource-pagination.ts';
import type { DeploymentRow } from '#lib/features/templates/lib/template-deployments-list.ts';

const NAME_COLUMN_GROW = 2;
const COLUMN_WIDTH = {
	template: 220,
	phase: 150,
	address: 240,
	created: 112,
} as const;

interface DeploymentsTableProps {
	rows: readonly DeploymentRow[];
	isLoading: boolean;
	isError: boolean;
	onOpen: (deploymentId: string) => void;
	onRetry: () => void;
	sortConfig: ResourceSortConfig;
	pagination: ResourcePaginationConfig;
	footer: string;
	empty: Snippet;
}
</script>

<script lang="ts">
import { renderSnippet } from '@tanstack/svelte-table';
import ResourceDataTable from '#lib/components/resource/table/resource-data-table.svelte';
import {
	type ResourceColumnDefs,
	resourceColumnHelper,
} from '#lib/components/resource/table/resource-table-model.ts';
import {
	copyableCell,
	timestampCell,
} from '#lib/components/resource/table/rich-cells.ts';
import DeploymentPhaseBadge from '#lib/features/templates/components/deployment-phase-badge.svelte';
import TemplateIcon from '#lib/features/templates/components/template-icon.svelte';
import { templateName } from '#lib/features/templates/lib/template-deployments-list.ts';

let {
	rows,
	isLoading,
	isError,
	onOpen,
	onRetry,
	sortConfig,
	pagination,
	footer,
	empty,
}: DeploymentsTableProps = $props();

const column = resourceColumnHelper<DeploymentRow>();
const columns: ResourceColumnDefs<DeploymentRow> = [
	column.accessor((row) => row.deployment.name, {
		id: 'name',
		header: 'Name',
		meta: { grow: NAME_COLUMN_GROW },
		cell: ({ row }) => renderSnippet(nameCell, row.original),
	}),
	column.accessor((row) => row.deployment.phase, {
		id: 'phase',
		header: 'Phase',
		meta: { width: COLUMN_WIDTH.phase },
		cell: ({ row }) => renderSnippet(phaseCell, row.original),
	}),
	column.accessor((row) => templateName(row), {
		id: 'template',
		header: 'Template',
		meta: { width: COLUMN_WIDTH.template, visibleFrom: 'md' },
		cell: ({ row }) => renderSnippet(templateCell, row.original),
	}),
	column.accessor((row) => row.deployment.address, {
		id: 'address',
		header: 'Address',
		meta: { width: COLUMN_WIDTH.address, visibleFrom: 'lg' },
		cell: ({ getValue }) => copyableCell(getValue(), 'Copy address'),
	}),
	column.accessor((row) => row.deployment.createdAt, {
		id: 'created',
		header: 'Created',
		meta: { width: COLUMN_WIDTH.created, visibleFrom: 'lg' },
		cell: ({ getValue }) => timestampCell(getValue()),
	}),
];
</script>

{#snippet nameCell(row: DeploymentRow)}
	<span class="flex min-w-0 items-center gap-x-3">
		{#if row.template}
			<TemplateIcon template={row.template} size="md" />
		{/if}
		<span class="flex min-w-0 flex-col">
			<span class="truncate text-(--text-primary) text-sm">
				{row.deployment.name}
			</span>
			<span class="truncate text-(--text-muted) text-xs md:hidden">
				{templateName(row)}
			</span>
		</span>
	</span>
{/snippet}

{#snippet templateCell(row: DeploymentRow)}
	<span class="truncate text-(--text-muted)">{templateName(row)}</span>
{/snippet}

{#snippet phaseCell(row: DeploymentRow)}
	<DeploymentPhaseBadge deployment={row.deployment} />
{/snippet}

<ResourceDataTable
	caption="Deployments"
	variant="framed"
	{columns}
	data={rows}
	getRowId={(row) => row.deployment.id}
	rowLabel={(row) => row.deployment.name}
	{sortConfig}
	sortedByServer
	{pagination}
	{footer}
	{isLoading}
	errorMessage={isError ? "Couldn't load deployments" : undefined}
	{onRetry}
	{empty}
	onRowClick={onOpen}
/>
