<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ProjectSummary } from '@snapflow/api-client';
import {
	COUNT_COLUMN,
	TIME_COLUMN,
} from '#lib/components/resource/table/resource-columns.ts';
import type { ProjectsList } from '#lib/features/projects/state/projects-list.svelte.ts';

interface ProjectsTableProps {
	list: ProjectsList;
}

const COLUMN_GROW = { project: 3, tags: 2 } as const;
const SHOWN_TAGS = 2;
</script>

<script lang="ts">
import { renderSnippet } from '@tanstack/svelte-table';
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
import { projectHref } from '#lib/features/environments/lib/environment-routes.ts';
import TagBadges from '#lib/features/tags/components/tag-badges.svelte';
import { formatCount } from '#lib/utils/format.ts';
import { pluralize } from '#lib/utils/text.ts';
import { goto } from '$app/navigation';
import Folder from '~icons/keyline-icons/folder-two-tone';

let { list }: ProjectsTableProps = $props();

const column = resourceColumnHelper<ProjectSummary>();
const columns: ResourceColumnDefs<ProjectSummary> = [
	column.accessor('name', {
		header: 'Project',
		meta: { grow: COLUMN_GROW.project },
		cell: ({ row }) =>
			resourceNameCell({
				name: row.original.name,
				href: projectHref(row.original.id),
				tile: { icon: Folder },
				secondary: row.original.description,
			}),
	}),
	column.accessor('serviceCount', {
		id: 'services',
		header: 'Services',
		meta: COUNT_COLUMN,
		cell: ({ getValue }) =>
			resourceTextCell({ label: formatCount(getValue()) }),
	}),
	column.accessor('sandboxCount', {
		id: 'sandboxes',
		header: 'Sandboxes',
		enableSorting: false,
		meta: { ...COUNT_COLUMN, visibleFrom: 'md' },
		cell: ({ getValue }) =>
			resourceTextCell({ label: formatCount(getValue()) }),
	}),
	column.accessor('environmentCount', {
		id: 'environments',
		header: 'Environments',
		enableSorting: false,
		meta: { ...COUNT_COLUMN, visibleFrom: 'md' },
		cell: ({ getValue }) =>
			resourceTextCell({ label: formatCount(getValue()) }),
	}),
	column.accessor('tags', {
		header: 'Tags',
		enableSorting: false,
		meta: { grow: COLUMN_GROW.tags, visibleFrom: 'lg' },
		cell: ({ row }) => renderSnippet(tagsCell, row.original),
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
];
</script>

{#snippet tagsCell(project: ProjectSummary)}
	{#if project.tags.length > 0}
		<span class="flex min-w-0 items-center gap-1.5">
			<TagBadges tags={project.tags} limit={SHOWN_TAGS} />
		</span>
	{:else}
		<EmptyCell />
	{/if}
{/snippet}

{#snippet actionsCell(project: ProjectSummary)}
	<ResourceRowActions
		label={`Actions for ${project.name}`}
		actions={list.actions(project)}
	/>
{/snippet}

<ResourceDataTable
	caption="Projects"
	{columns}
	data={list.projects}
	getRowId={(project) => project.id}
	rowLabel={(project) => project.name}
	sortConfig={list.sortConfig}
	sortedByServer
	footer={pluralize(list.projects.length, 'project')}
	onRowClick={(projectId) => void goto(projectHref(projectId))}
/>
