<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ServiceListItem } from '@snapflow/api-client';
import type { IconComponent } from '#lib/components/icons/icon-component.ts';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import type { ResourceSelection } from '#lib/components/resource/resource-selection.svelte.ts';
import {
	STATUS_COLUMN,
	TIME_COLUMN,
} from '#lib/components/resource/table/resource-columns.ts';
import type { ServiceCollection } from '#lib/features/environments/state/service-collection.svelte.ts';

interface ServicesTableProps {
	list: ServiceCollection;
	showProject?: boolean;
	rowActions: (service: ServiceListItem) => readonly ResourceRowAction[];
	selection?: ResourceSelection<ServiceListItem>;
	emptyMessage?: string;
	emptyIcon?: IconComponent;
}

const COLUMN_GROW = {
	service: 3,
	project: 2,
	domain: 3,
	tags: 2,
	machine: 2,
} as const;
const SHOWN_TAGS = 1;
</script>

<script lang="ts">
import { renderComponent, renderSnippet } from '@tanstack/svelte-table';
import ResourceRowActions from '#lib/components/resource/resource-row-actions.svelte';
import EmptyCell from '#lib/components/resource/table/empty-cell.svelte';
import {
	resourceNameCell,
	resourceTextCell,
} from '#lib/components/resource/table/resource-cells.ts';
import ResourceDataTable from '#lib/components/resource/table/resource-data-table.svelte';
import {
	type ResourceColumnDefs,
	resourceColumnHelper,
} from '#lib/components/resource/table/resource-table-model.ts';
import { timestampCell } from '#lib/components/resource/table/rich-cells.ts';
import ServiceDomainLinks from '#lib/features/services/components/service-domain-links.svelte';
import ServiceStateBadge from '#lib/features/services/components/service-state-badge.svelte';
import { serviceHref } from '#lib/features/services/lib/navigation/service-routes.ts';
import {
	serviceTile,
	serviceTypeLabel,
} from '#lib/features/services/lib/service-kind.ts';
import TagBadges from '#lib/features/tags/components/tag-badges.svelte';
import { pluralize } from '#lib/utils/text.ts';
import { goto } from '$app/navigation';

let {
	list,
	showProject = false,
	rowActions,
	selection,
	emptyMessage,
	emptyIcon,
}: ServicesTableProps = $props();

const column = resourceColumnHelper<ServiceListItem>();
const columns: ResourceColumnDefs<ServiceListItem> = $derived([
	...(selection
		? [
				column.display({
					id: 'selection',
					header: 'Select',
					meta: { variant: 'selection' },
				}),
			]
		: []),
	column.accessor('name', {
		header: 'Service',
		meta: { grow: COLUMN_GROW.service },
		cell: ({ row }) =>
			resourceNameCell({
				name: row.original.name,
				href: serviceHref(row.original, row.original.projectId),
				tile: {
					...serviceTile(row.original),
					label: serviceTypeLabel(row.original),
				},
				secondary: row.original.description,
			}),
	}),
	...(showProject
		? [
				column.accessor('projectName', {
					header: 'Project',
					enableSorting: false,
					meta: { grow: COLUMN_GROW.project, visibleFrom: 'md' },
					cell: ({ row }) =>
						resourceTextCell({
							label: row.original.projectName,
							sublabel: row.original.environmentName,
						}),
				}),
			]
		: []),
	column.accessor('runtimeState', {
		id: 'status',
		header: 'Status',
		enableSorting: false,
		meta: STATUS_COLUMN,
		cell: ({ row }) => renderSnippet(stateCell, row.original),
	}),
	column.accessor('domains', {
		header: 'Domain',
		enableSorting: false,
		meta: { grow: COLUMN_GROW.domain, visibleFrom: 'xl' },
		cell: ({ getValue }) =>
			renderComponent(ServiceDomainLinks, { domains: getValue() }),
	}),
	column.accessor('tags', {
		header: 'Tags',
		enableSorting: false,
		meta: { grow: COLUMN_GROW.tags, visibleFrom: '2xl' },
		cell: ({ row }) => renderSnippet(tagsCell, row.original),
	}),
	column.display({
		id: 'machine',
		header: 'Machine',
		meta: { grow: COLUMN_GROW.machine, visibleFrom: 'lg' },
		cell: ({ row }) =>
			resourceTextCell({
				label: list.placement(row.original),
			}),
	}),
	column.accessor('lastDeployedAt', {
		id: 'deployed',
		header: 'Deployed',
		meta: { ...TIME_COLUMN, visibleFrom: 'md' },
		cell: ({ row }) => timestampCell(row.original.lastDeployedAt),
	}),
	column.display({
		id: 'actions',
		header: 'Actions',
		meta: { variant: 'actions' },
		cell: ({ row }) => renderSnippet(actionsCell, row.original),
	}),
]);

function openService(serviceId: string): void {
	const service = list.shown.find(({ id }) => id === serviceId);
	if (service) void goto(serviceHref(service, service.projectId));
}
</script>

{#snippet tagsCell(service: ServiceListItem)}
	{#if service.tags.length > 0}
		<span class="flex min-w-0 items-center gap-1.5">
			<TagBadges tags={service.tags} limit={SHOWN_TAGS} />
		</span>
	{:else}
		<EmptyCell />
	{/if}
{/snippet}

{#snippet stateCell(service: ServiceListItem)}
	<ServiceStateBadge {service} />
{/snippet}

{#snippet actionsCell(service: ServiceListItem)}
	<ResourceRowActions
		label={`Actions for ${service.name}`}
		actions={rowActions(service)}
	/>
{/snippet}

<ResourceDataTable
	caption="Services"
	{columns}
	data={list.shown}
	getRowId={(service) => service.id}
	rowLabel={(service) => service.name}
	sortConfig={list.sortConfig}
	sortedByServer
	onRowClick={openService}
	rowContextMenu
	footer={pluralize(list.shown.length, 'service')}
	{emptyMessage}
	{emptyIcon}
	selection={selection && {
		selectedRowIds: selection.ids,
		onChange: (ids) => (selection.ids = ids),
	}}
/>
