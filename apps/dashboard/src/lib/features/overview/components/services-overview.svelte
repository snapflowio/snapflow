<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { ServiceListItem } from '@snapflow/api-client';
import { createQuery } from '@tanstack/svelte-query';
import { allServicesQueryOptions } from '#lib/api/services/services.ts';
import EmptyState from '#lib/components/feedback/empty-state.svelte';
import QueryView from '#lib/components/feedback/query-view.svelte';
import ResourceFilterPanel from '#lib/components/resource/filter/resource-filter-panel.svelte';
import ResourceListPage from '#lib/components/resource/resource-list-page.svelte';
import ResourceNoResults from '#lib/components/resource/resource-no-results.svelte';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { copyWithToast } from '#lib/components/ui/clipboard/copy-with-toast.ts';
import ServicesTable from '#lib/features/environments/components/services-table.svelte';
import { environmentHref } from '#lib/features/environments/lib/environment-routes.ts';
import { SERVICE_SEARCH_PLACEHOLDER } from '#lib/features/environments/lib/environment-services.ts';
import { ServiceCollection } from '#lib/features/environments/state/service-collection.svelte.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';
import { goto } from '$app/navigation';
import Copy from '~icons/keyline-icons/copy-two-tone';
import FolderOpen from '~icons/keyline-icons/folder-open-two-tone';
import Layers from '~icons/keyline-icons/layers-two-tone';

const query = createQuery(() => allServicesQueryOptions());
const list = new ServiceCollection(() => ({
	services: query.data ?? [],
	acrossProjects: true,
}));

function rowActions(service: ServiceListItem): ResourceRowAction[] {
	return [
		{
			icon: FolderOpen,
			label: 'Open environment',
			onSelect: () =>
				void goto(environmentHref(service.projectId, service.environmentId)),
		},
		{
			icon: Copy,
			label: 'Copy ID',
			onSelect: () => void copyWithToast(service.id, 'service ID'),
		},
	];
}
</script>

{#snippet filters()}
	<ResourceFilterPanel quickFields={list.filters.fields} />
{/snippet}

{#snippet emptyActions()}
	<Chip variant="secondary" href={resolvePath(Path.PROJECTS)}>
		Open projects
	</Chip>
{/snippet}

<ResourceListPage
	title="Services"
	search={{
		value: list.search.value,
		onChange: (value) => (list.search.value = value),
		placeholder: SERVICE_SEARCH_PLACEHOLDER,
	}}
	filterTags={list.filters.tags}
	filter={{ active: list.filters.tags.length > 0, content: filters }}
	sort={list.sortConfig}
>
	<QueryView
		{query}
		errorMessage="Couldn't load services"
		loadingMessage="Loading services"
	>
		{#if list.all.length === 0}
			<EmptyState
				icon={Layers}
				bordered={false}
				title="No services yet"
				description="Applications, databases and compose stacks from every project appear here."
				actions={emptyActions}
			/>
		{:else if list.shown.length === 0}
			<ResourceNoResults
				search={list.search.value}
				filterCount={list.filters.tags.length}
				filters={list.filters.tags}
				resource="services"
				onClear={list.clearSearchAndFilters}
			/>
		{:else}
			<ServicesTable {list} showProject {rowActions} />
		{/if}
	</QueryView>
</ResourceListPage>
