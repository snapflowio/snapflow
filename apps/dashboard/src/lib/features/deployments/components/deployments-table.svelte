<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { DeploymentListItem } from '@snapflow/api-client';
import type { Snippet } from 'svelte';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import {
	STATUS_COLUMN,
	TIME_COLUMN,
} from '#lib/components/resource/table/resource-columns.ts';

const COLUMN_WIDTH = {
	index: 64,
	duration: 120,
} as const;
const SERVICE_COLUMN_GROW = 1.5;
const TITLE_COLUMN_GROW = 2;
const SUBLABEL_SEPARATOR = ' · ';

interface DeploymentsTableProps {
	caption: string;
	deployments: readonly DeploymentListItem[];
	showService: boolean;
	isLoading: boolean;
	isFetching: boolean;
	isError: boolean;
	hasMore?: boolean;
	loadingMore?: boolean;
	onLoadMore?: () => void;
	onRetry: () => void;
	openDeploymentId: string | null;
	onOpen: (deploymentId: string) => void;
	rowActions: (deployment: DeploymentListItem) => readonly ResourceRowAction[];
	empty: Snippet;
}
</script>

<script lang="ts">
import { renderSnippet } from '@tanstack/svelte-table';
import ResourceRowActions from '#lib/components/resource/resource-row-actions.svelte';
import { resourceTextCell } from '#lib/components/resource/table/resource-cells.ts';
import ResourceDataTable from '#lib/components/resource/table/resource-data-table.svelte';
import {
	type ResourceColumnDefs,
	resourceColumnHelper,
} from '#lib/components/resource/table/resource-table-model.ts';
import { timestampCell } from '#lib/components/resource/table/rich-cells.ts';
import DeploymentStatusBadge from '#lib/features/deployments/components/deployment-status-badge.svelte';
import {
	deploymentDurationLabel,
	deploymentKindLabel,
	deploymentOriginLabel,
} from '#lib/features/deployments/lib/deployment-status.ts';
import ServiceSummaryCell from '#lib/features/services/components/service-summary-cell.svelte';
import { secondClock } from '#lib/utils/clock.svelte.ts';
import { countLabel } from '#lib/utils/format.ts';

let {
	caption,
	deployments,
	showService,
	isLoading,
	isFetching,
	isError,
	hasMore,
	loadingMore,
	onLoadMore,
	onRetry,
	openDeploymentId,
	onOpen,
	rowActions,
	empty,
}: DeploymentsTableProps = $props();

function titleSublabel(deployment: DeploymentListItem): string {
	return [
		deploymentKindLabel(deployment.kind),
		deploymentOriginLabel(deployment),
		deployment.description,
	]
		.filter((part) => part && part !== deployment.title)
		.join(SUBLABEL_SEPARATOR);
}

function rowIndex(index: number): string {
	return String(deployments.length - index);
}

const column = resourceColumnHelper<DeploymentListItem>();
const leadingColumns: ResourceColumnDefs<DeploymentListItem> = $derived(
	showService
		? [
				column.display({
					id: 'service',
					header: 'Service',
					meta: { grow: SERVICE_COLUMN_GROW },
					cell: ({ row }) => renderSnippet(serviceCell, row.original),
				}),
			]
		: [
				column.display({
					id: 'index',
					header: '#',
					meta: { width: COLUMN_WIDTH.index },
					cell: ({ row }) => resourceTextCell({ label: rowIndex(row.index) }),
				}),
			]
);
const columns: ResourceColumnDefs<DeploymentListItem> = $derived([
	...leadingColumns,
	column.accessor('title', {
		header: 'Title',
		meta: { grow: TITLE_COLUMN_GROW },
		cell: ({ row }) =>
			resourceTextCell({
				label: row.original.title,
				sublabel: titleSublabel(row.original),
			}),
	}),
	column.accessor('status', {
		header: 'Status',
		meta: { ...STATUS_COLUMN, compact: true },
		cell: ({ row }) => renderSnippet(statusCell, row.original),
	}),
	column.display({
		id: 'duration',
		header: 'Duration',
		meta: { width: COLUMN_WIDTH.duration, visibleFrom: 'lg' },
		cell: ({ row }) =>
			resourceTextCell({
				label: deploymentDurationLabel(row.original, secondClock.now),
			}),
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
		meta: { variant: 'actions' },
		cell: ({ row }) => renderSnippet(actionsCell, row.original),
	}),
]);
</script>

{#snippet serviceCell(deployment: DeploymentListItem)}
	<ServiceSummaryCell service={deployment.service} />
{/snippet}

{#snippet statusCell(deployment: DeploymentListItem)}
	<DeploymentStatusBadge status={deployment.status} />
{/snippet}

{#snippet actionsCell(deployment: DeploymentListItem)}
	<ResourceRowActions
		label={`Actions for ${deployment.title}`}
		actions={rowActions(deployment)}
	/>
{/snippet}

<ResourceDataTable
	{caption}
	{columns}
	data={deployments}
	getRowId={(deployment) => deployment.id}
	rowLabel={(deployment) => deployment.title}
	{isLoading}
	{isFetching}
	errorMessage={isError ? "Couldn't load deployments" : undefined}
	{onRetry}
	{empty}
	footer={countLabel(deployments.length, 'deployment', undefined, hasMore)}
	selectedRowId={openDeploymentId}
	onRowClick={onOpen}
	{hasMore}
	{loadingMore}
	{onLoadMore}
/>
