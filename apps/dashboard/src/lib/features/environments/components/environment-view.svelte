<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const NO_SERVICES_MESSAGE = 'No services in this environment';

interface EnvironmentViewProps {
	projectId: string;
	environmentId: string;
}
</script>

<script lang="ts">
import PageSection from '#lib/components/detail/page-section.svelte';
import QueryView from '#lib/components/feedback/query-view.svelte';
import type { HeaderAction } from '#lib/components/page/header-actions.ts';
import { CollectionView } from '#lib/components/resource/collection-view.ts';
import ResourceFilterPanel from '#lib/components/resource/filter/resource-filter-panel.svelte';
import ResourceBulkActionBar from '#lib/components/resource/resource-bulk-action-bar.svelte';
import ResourceCardGrid from '#lib/components/resource/resource-card-grid.svelte';
import ResourceListPage from '#lib/components/resource/resource-list-page.svelte';
import ResourceNoResults from '#lib/components/resource/resource-no-results.svelte';
import ResourceRowContextMenu from '#lib/components/resource/resource-row-context-menu.svelte';
import ChipMenu from '#lib/components/ui/chip/chip-menu.svelte';
import IconButton from '#lib/components/ui/icon-button.svelte';
import EnvironmentSandboxes from '#lib/features/environments/components/environment-sandboxes.svelte';
import EnvironmentSwitcher from '#lib/features/environments/components/environment-switcher.svelte';
import ServicesTable from '#lib/features/environments/components/services-table.svelte';
import {
	newServiceHref,
	projectHref,
} from '#lib/features/environments/lib/environment-routes.ts';
import { SERVICE_SEARCH_PLACEHOLDER } from '#lib/features/environments/lib/environment-services.ts';
import { EnvironmentPage } from '#lib/features/environments/state/environment-page.svelte.ts';
import { ProjectEnvironments } from '#lib/features/environments/state/project-environments.svelte.ts';
import { useEnvironmentPane } from '#lib/features/environments/state/project-pane.svelte.ts';
import ServiceCard from '#lib/features/services/components/service-card.svelte';
import { serviceHref } from '#lib/features/services/lib/navigation/service-routes.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';
import { pluralize } from '#lib/utils/text.ts';
import Layers from '~icons/keyline-icons/layers-two-tone';
import Plus from '~icons/keyline-icons/plus-two-tone';
import Server from '~icons/keyline-icons/server-two-tone';
import SettingsIcon from '~icons/keyline-icons/settings-two-tone';

let { projectId, environmentId }: EnvironmentViewProps = $props();

useEnvironmentPane(() => ({ projectId, environmentId }));

const page = new EnvironmentPage(() => ({ projectId, environmentId }));
const environments = new ProjectEnvironments(() => ({
	projectId,
	environmentId,
}));
const project = $derived(page.projectQuery.data);
const environment = $derived(page.environmentQuery.data);
const selectable = $derived(page.bulkActions.length > 0);
const actions: readonly HeaderAction[] = $derived([
	{
		id: 'create',
		kind: 'primary',
		label: 'New service',
		icon: Plus,
		visible: page.canCreate,
		href: newServiceHref(projectId, environmentId),
	},
]);
</script>

<svelte:head>
	<title>
		{environment?.name ?? 'Environment'}
		· {project?.name ?? 'Project'} · Snapflow
	</title>
</svelte:head>

{#snippet titleControls()}
	<EnvironmentSwitcher {environments} {environmentId} />
	{#if environments.current &&
		!environments.current.isDefault &&
		environments.canWrite}
		{const current = $derived(environments.current)}
		<IconButton
			size="sm"
			label="Environment settings"
			icon={SettingsIcon}
			onclick={() => environments.openEdit(current)}
		/>
	{/if}
	{#if environments.current &&
		environments.current.serviceCount > 0 &&
		environments.canRelocate}
		{const current = $derived(environments.current)}
		<IconButton
			size="sm"
			label="Move to another machine"
			icon={Server}
			onclick={() => environments.openRelocate(current)}
		/>
	{/if}
{/snippet}

{#snippet filters()}
	<ResourceFilterPanel quickFields={page.list.filters.fields} />
{/snippet}

{#snippet variablesMenu()}
	<ChipMenu
		label="Shared variables"
		size="compact"
		actions={page.variablesActions}
	/>
{/snippet}

<div class="relative flex h-full min-h-0 min-w-0 flex-1 flex-col">
	<ResourceListPage
		breadcrumbs={[
			{ label: 'Projects', href: resolvePath(Path.PROJECTS) },
			{ label: project?.name ?? 'Project', href: projectHref(projectId) },
			{ label: environment?.name ?? 'Environment' },
		]}
		{titleControls}
		summary={pluralize(page.list.all.length, 'service')}
		{actions}
		trailing={variablesMenu}
		search={{
			value: page.list.search.value,
			onChange: (value) => (page.list.search.value = value),
			placeholder: SERVICE_SEARCH_PLACEHOLDER,
		}}
		filterTags={page.list.filters.tags}
		filter={{ active: page.list.filters.tags.length > 0, content: filters }}
		sort={page.list.sortConfig}
		layout={{
			view: page.view.current,
			onChange: (view) => {
				page.view.current = view;
			},
		}}
	>
		<div class="flex shrink-0 flex-col gap-8">
			<PageSection title="Services">
				<QueryView
					query={page.servicesQuery}
					errorMessage="Couldn't load services"
					loadingMessage="Loading services"
				>
					{#if page.list.all.length > 0 && page.list.shown.length === 0}
						<ResourceNoResults
							search={page.list.search.value}
							filterCount={page.list.filters.tags.length}
							filters={page.list.filters.tags}
							resource="services"
							onClear={page.list.clearSearchAndFilters}
						/>
					{:else if page.list.all.length === 0 ||
						page.view.current === CollectionView.Table}
						<ResourceRowContextMenu
							actionsFor={page.contextActions}
							onTarget={page.selection.retarget}
						>
							<ServicesTable
								list={page.list}
								rowActions={page.serviceActions}
								selection={selectable ? page.selection : undefined}
								emptyMessage={NO_SERVICES_MESSAGE}
								emptyIcon={Layers}
							/>
						</ResourceRowContextMenu>
					{:else}
						<ResourceRowContextMenu
							actionsFor={page.contextActions}
							onTarget={page.selection.retarget}
						>
							<ResourceCardGrid>
								{#each page.list.shown as service (service.id)}
									<ServiceCard
										{service}
										placement={page.list.placement(service)}
										href={serviceHref(service, projectId)}
										{selectable}
										selecting={page.selecting}
										selected={page.selection.ids.includes(service.id)}
										onSelectedChange={(selected) =>
											page.toggle(service, selected)}
									/>
								{/each}
							</ResourceCardGrid>
						</ResourceRowContextMenu>
					{/if}
				</QueryView>
			</PageSection>
			{#if page.canReadSandboxes}
				<EnvironmentSandboxes
					{projectId}
					{environmentId}
					count={environments.current?.sandboxCount}
					canCreate={page.canCreateSandbox}
				/>
			{/if}
		</div>
	</ResourceListPage>
	<ResourceBulkActionBar
		selectedIds={page.selection.selected.map(({ id }) => id)}
		actions={page.bulkActions}
		onClear={page.selection.clear}
	/>
</div>
