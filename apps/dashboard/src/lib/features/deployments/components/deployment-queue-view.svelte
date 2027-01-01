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
	STATUS_COLUMN,
	TIME_COLUMN,
} from '#lib/components/resource/table/resource-columns.ts';

const SERVICE_COLUMN_GROW = 1.5;
const TITLE_COLUMN_GROW = 2;
</script>

<script lang="ts">
import type { DeploymentListItem } from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import { renderSnippet } from '@tanstack/svelte-table';
import {
	cancelDeploymentMutationOptions,
	deploymentQueueQueryOptions,
} from '#lib/api/deployments.ts';
import EmptyState from '#lib/components/feedback/empty-state.svelte';
import ResourceListPage from '#lib/components/resource/resource-list-page.svelte';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import ResourceRowActions from '#lib/components/resource/resource-row-actions.svelte';
import EmptyCell from '#lib/components/resource/table/empty-cell.svelte';
import { resourceTextCell } from '#lib/components/resource/table/resource-cells.ts';
import ResourceDataTable from '#lib/components/resource/table/resource-data-table.svelte';
import {
	type ResourceColumnDefs,
	resourceColumnHelper,
} from '#lib/components/resource/table/resource-table-model.ts';
import { timestampCell } from '#lib/components/resource/table/rich-cells.ts';
import Tooltip from '#lib/components/ui/tooltip/tooltip.svelte';
import DeploymentQueueSummary from '#lib/features/deployments/components/deployment-queue-summary.svelte';
import DeploymentStatusBadge from '#lib/features/deployments/components/deployment-status-badge.svelte';
import {
	canCancelDeployment,
	deploymentKindLabel,
} from '#lib/features/deployments/lib/deployment-status.ts';
import { deploymentOwnerLink } from '#lib/features/deployments/state/deployments-list.svelte.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import ServiceSummaryCell from '#lib/features/services/components/service-summary-cell.svelte';
import { pluralize } from '#lib/utils/text.ts';
import { goto } from '$app/navigation';
import Ban from '~icons/keyline-icons/ban-two-tone';
import ListTodo from '~icons/keyline-icons/list-todo-two-tone';
import SquareArrowOutUpRight from '~icons/keyline-icons/square-arrow-out-up-right-two-tone';

const permission = getOrganizationPermission();
const queueQuery = createQuery(() => deploymentQueueQueryOptions());
const cancel = createMutation(() => cancelDeploymentMutationOptions());
const canCancel = $derived(permission.can({ deployments: ['cancel'] }));
const items = $derived(queueQuery.data?.items ?? []);

function rowActions(deployment: DeploymentListItem): ResourceRowAction[] {
	const owner = deploymentOwnerLink(deployment);
	return [
		{
			icon: SquareArrowOutUpRight,
			label: owner?.label ?? 'Open service',
			onSelect: () => {
				if (owner) void goto(owner.href);
			},
			visible: owner !== null,
		},
		{
			icon: Ban,
			label: 'Cancel',
			destructive: true,
			disabled: cancel.isPending,
			onSelect: () => cancel.mutate(deployment),
			visible: canCancel && canCancelDeployment(deployment),
		},
	];
}

const column = resourceColumnHelper<DeploymentListItem>();
const columns: ResourceColumnDefs<DeploymentListItem> = [
	column.display({
		id: 'service',
		header: 'Service',
		meta: { grow: SERVICE_COLUMN_GROW },
		cell: ({ row }) => renderSnippet(serviceCell, row.original),
	}),
	column.accessor('title', {
		header: 'Title',
		meta: { grow: TITLE_COLUMN_GROW },
		cell: ({ row }) =>
			resourceTextCell({
				label: row.original.title,
				sublabel: deploymentKindLabel(row.original.kind),
			}),
	}),
	column.accessor('status', {
		header: 'Status',
		meta: { ...STATUS_COLUMN, compact: true },
		cell: ({ row }) => renderSnippet(statusCell, row.original),
	}),
	column.accessor('createdAt', {
		id: 'added',
		header: 'Added',
		meta: { ...TIME_COLUMN, visibleFrom: 'md' },
		cell: ({ getValue }) => timestampCell(getValue()),
	}),
	column.accessor('startedAt', {
		id: 'processed',
		header: 'Processed',
		meta: { ...TIME_COLUMN, visibleFrom: 'lg' },
		cell: ({ getValue }) => timestampCell(getValue()),
	}),
	column.accessor('errorMessage', {
		id: 'error',
		header: 'Error',
		meta: { grow: 1, visibleFrom: 'xl' },
		cell: ({ row }) => renderSnippet(errorCell, row.original),
	}),
	column.display({
		id: 'actions',
		header: 'Actions',
		meta: { variant: 'actions' },
		cell: ({ row }) => renderSnippet(actionsCell, row.original),
	}),
];
</script>

{#snippet serviceCell(deployment: DeploymentListItem)}
	<ServiceSummaryCell service={deployment.service} />
{/snippet}

{#snippet statusCell(deployment: DeploymentListItem)}
	<DeploymentStatusBadge status={deployment.status} />
{/snippet}

{#snippet errorCell(deployment: DeploymentListItem)}
	{#if deployment.errorMessage}
		{const message = $derived(deployment.errorMessage)}
		<Tooltip content={message} tapToShow>
			{#snippet child({ props })}
				<span
					{...{ ...props, tabindex: 0 }}
					class="block min-w-0 truncate rounded-sm text-(--text-muted) outline-none focus-visible:focus-ring-inset"
				>
					{message}
				</span>
			{/snippet}
		</Tooltip>
	{:else}
		<EmptyCell />
	{/if}
{/snippet}

{#snippet actionsCell(deployment: DeploymentListItem)}
	<ResourceRowActions
		label={`Actions for ${deployment.title}`}
		actions={rowActions(deployment)}
	/>
{/snippet}

{#snippet emptyState()}
	<EmptyState
		icon={ListTodo}
		title="No queued deployments"
		description="Deployments waiting for a build slot appear here."
		bordered={false}
	/>
{/snippet}

<ResourceListPage title="Queue">
	<DeploymentQueueSummary deployments={items} />
	<ResourceDataTable
		caption="Deployment queue"
		{columns}
		data={items}
		getRowId={(deployment) => deployment.id}
		rowLabel={(deployment) => deployment.title}
		isLoading={queueQuery.isLoading}
		isFetching={queueQuery.isFetching}
		errorMessage={queueQuery.isError
			? "Couldn't load the deployment queue"
			: undefined}
		onRetry={() => void queueQuery.refetch()}
		empty={emptyState}
		footer={pluralize(items.length, 'deployment')}
	/>
</ResourceListPage>
