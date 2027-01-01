<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import QueryView from '#lib/components/feedback/query-view.svelte';
import { CollectionView } from '#lib/components/resource/collection-view.ts';
import ResourceFilterPanel from '#lib/components/resource/filter/resource-filter-panel.svelte';
import ResourceCardGrid from '#lib/components/resource/resource-card-grid.svelte';
import type { ResourceCreateAction } from '#lib/components/resource/resource-header.svelte';
import ResourceListEmpty from '#lib/components/resource/resource-list-empty.svelte';
import ResourceListPage from '#lib/components/resource/resource-list-page.svelte';
import ProjectCard from '#lib/features/projects/components/project-card.svelte';
import ProjectsTable from '#lib/features/projects/components/projects-table.svelte';
import { PROJECT_SEARCH_PLACEHOLDER } from '#lib/features/projects/lib/projects-list.ts';
import { ProjectsList } from '#lib/features/projects/state/projects-list.svelte.ts';
import Folder from '~icons/keyline-icons/folder-two-tone';

const NEW_PROJECT_LABEL = 'New project';
const EMPTY_DESCRIPTION =
	'Create a project to organize your environments and services.';
const NO_ACCESS_DESCRIPTION =
	'You see the projects you create and the ones an owner or admin gives you access to.';

const list = new ProjectsList();
const create = $derived<ResourceCreateAction>({
	label: NEW_PROJECT_LABEL,
	onSelect: list.openCreate,
	disabled: list.createDisabledReason !== undefined,
	disabledReason: list.createDisabledReason,
});
</script>

{#snippet filters()}
	<ResourceFilterPanel
		quickFields={[
			{
				id: 'tag',
				label: 'Tags',
				options: list.tagOptions,
				values: list.tagIds,
				onChange: list.setTagIds,
			},
		]}
	/>
{/snippet}

<ResourceListPage
	title="Projects"
	search={{
		value: list.search.value,
		onChange: (value) => (list.search.value = value),
		placeholder: PROJECT_SEARCH_PLACEHOLDER,
	}}
	filterTags={list.filterTags}
	filter={list.tagOptions.length > 0
		? { active: list.filterTags.length > 0, content: filters }
		: undefined}
	sort={list.sortConfig}
	layout={{
		view: list.view.current,
		onChange: (view) => {
			list.view.current = view;
		},
	}}
	{create}
	actions={list.headerActions}
>
	<QueryView
		query={list.projectsQuery}
		errorMessage="Couldn't load projects"
		loadingMessage="Loading projects"
	>
		{#if list.projects.length === 0}
			<ResourceListEmpty
				icon={Folder}
				message="No projects yet"
				description={list.seesAllProjects
					? EMPTY_DESCRIPTION
					: NO_ACCESS_DESCRIPTION}
				{create}
				search={list.search.value}
				filterCount={list.filterTags.length}
				filters={list.filterTags}
				resource="projects"
				onClear={list.clearSearchAndFilters}
			/>
		{:else if list.view.current === CollectionView.Table}
			<ProjectsTable {list} />
		{:else}
			<ResourceCardGrid>
				{#each list.projects as project (project.id)}
					<ProjectCard {project} actions={list.actions(project)} />
				{/each}
			</ResourceCardGrid>
		{/if}
	</QueryView>
</ResourceListPage>
