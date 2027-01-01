<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { ContainerState, type ServiceContainer } from '@snapflow/api-client';
import {
	COUNT_COLUMN,
	STATUS_COLUMN,
	TIME_COLUMN,
} from '#lib/components/resource/table/resource-columns.ts';
import { ServicePage } from '#lib/features/services/lib/navigation/service-routes.ts';
import FolderTree from '~icons/keyline-icons/folder-tree-two-tone';
import Scroll from '~icons/keyline-icons/scroll-two-tone';
import SquareTerminal from '~icons/keyline-icons/square-terminal-two-tone';

const CONTAINER_PAGES = [
	{ page: ServicePage.Logs, icon: Scroll },
	{ page: ServicePage.Terminal, icon: SquareTerminal },
	{ page: ServicePage.Files, icon: FolderTree },
] as const;

const COLUMN_WIDTH = { replica: 104 } as const;

const CONTAINER_REFRESH_MILLISECONDS = 10_000;

function containerStatus({ state, health }: ServiceContainer): string {
	return state === ContainerState.Running ? (health ?? state) : state;
}
</script>

<script lang="ts">
import {
	createMutation,
	createQuery,
	type Mutation,
	useMutationState,
} from '@tanstack/svelte-query';
import { renderSnippet } from '@tanstack/svelte-table';
import {
	CONTAINER_RESTART_MUTATION_KEY,
	restartServiceContainerMutationOptions,
	type ServiceContainerRestart,
	serviceContainersQueryOptions,
} from '#lib/api/services/runtime.ts';
import EmptyState from '#lib/components/feedback/empty-state.svelte';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import ResourceRowActions from '#lib/components/resource/resource-row-actions.svelte';
import ResourceStateBadge from '#lib/components/resource/resource-state-badge.svelte';
import { resourceTextCell } from '#lib/components/resource/table/resource-cells.ts';
import ResourceDataTable from '#lib/components/resource/table/resource-data-table.svelte';
import {
	type ResourceColumnDefs,
	resourceColumnHelper,
} from '#lib/components/resource/table/resource-table-model.ts';
import { timestampCell } from '#lib/components/resource/table/rich-cells.ts';
import {
	replicaNumber,
	serviceContainerHref,
} from '#lib/features/services/lib/containers/service-container.ts';
import { servicePageLabel } from '#lib/features/services/lib/navigation/service-navigation.ts';
import { getServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';
import { goto } from '$app/navigation';
import Container from '~icons/keyline-icons/container-two-tone';
import RotateCw from '~icons/keyline-icons/rotate-cw-two-tone';

const detail = getServiceDetail();
const query = createQuery(() => ({
	...serviceContainersQueryOptions(detail.serviceId),
	refetchInterval: CONTAINER_REFRESH_MILLISECONDS,
}));
const restart = createMutation(() => restartServiceContainerMutationOptions());
const restarts = useMutationState<
	ServiceContainerRestart | undefined,
	Mutation<unknown, Error, ServiceContainerRestart>
>({
	filters: { mutationKey: CONTAINER_RESTART_MUTATION_KEY, status: 'pending' },
	select: ({ state }) => state.variables,
});

const column = resourceColumnHelper<ServiceContainer>();
const dataColumns: ResourceColumnDefs<ServiceContainer> = [
	column.accessor('name', {
		header: 'Container',
		meta: { grow: 1 },
		cell: ({ getValue }) => resourceTextCell({ label: getValue() }),
	}),
	column.accessor('replicaIndex', {
		header: 'Replica',
		meta: { width: COLUMN_WIDTH.replica },
		cell: ({ getValue }) =>
			resourceTextCell({ label: String(replicaNumber(getValue())) }),
	}),
	column.accessor('state', {
		header: 'Status',
		meta: STATUS_COLUMN,
		cell: ({ row }) => renderSnippet(stateCell, row.original),
	}),
	column.accessor('restarts', {
		header: 'Restarts',
		meta: { ...COUNT_COLUMN, visibleFrom: 'md' },
		cell: ({ getValue }) => resourceTextCell({ label: String(getValue()) }),
	}),
	column.accessor('readyAt', {
		header: 'Ready since',
		meta: { ...TIME_COLUMN, visibleFrom: 'lg' },
		cell: ({ getValue }) => timestampCell(getValue()),
	}),
];
const actionsColumn = column.display({
	id: 'actions',
	header: 'Actions',
	meta: { variant: 'actions' },
	cell: ({ row }) => renderSnippet(actionsCell, row.original),
});
const columns = $derived(
	detail.canDeploy || detail.isCompose
		? [...dataColumns, actionsColumn]
		: dataColumns
);

function isRestarting({ workloadId, name }: ServiceContainer): boolean {
	return restarts.some(
		(pending) =>
			pending?.workloadId === workloadId && pending.containerName === name
	);
}

function openPages({ name }: ServiceContainer): ResourceRowAction[] {
	if (!detail.isCompose) return [];
	return CONTAINER_PAGES.map(({ page, icon }) => ({
		icon,
		label: servicePageLabel(page),
		visible: detail.canOpen(page),
		onSelect: () =>
			void goto(
				serviceContainerHref(detail.service, detail.projectId, page, name)
			),
	}));
}
</script>

{#snippet stateCell(container: ServiceContainer)}
	<ResourceStateBadge
		state={isRestarting(container)
			? ContainerState.Restarting
			: containerStatus(container)}
		errorReason={container.healthFailure ?? container.termination?.message}
	/>
{/snippet}

{#snippet actionsCell(container: ServiceContainer)}
	<ResourceRowActions
		label={`Actions for ${container.name}`}
		rowName={container.name}
		quick={[
			{
				icon: RotateCw,
				label: 'Restart',
				visible: detail.canDeploy,
				disabled: isRestarting(container),
				disabledReason: isRestarting(container) ? 'Restarting' : undefined,
				onSelect: () =>
					restart.mutate({
						serviceId: detail.serviceId,
						workloadId: container.workloadId,
						containerName: container.name,
					}),
			},
		]}
		actions={openPages(container)}
	/>
{/snippet}

{#snippet emptyState()}
	<EmptyState
		icon={Container}
		title="No containers are running"
		description="Deploy or start the service to see its containers."
		size="sm"
		bordered={false}
	/>
{/snippet}

<ResourceDataTable
	caption="Containers"
	{columns}
	data={query.data?.containers ?? []}
	getRowId={(container) => `${container.workloadId}:${container.name}`}
	rowLabel={(container) => container.name}
	isLoading={query.isPending}
	errorMessage={query.isError ? "Couldn't load the containers" : undefined}
	onRetry={() => void query.refetch()}
	empty={emptyState}
/>
