<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const SEARCH_PLACEHOLDER = 'Search environments';
const SUMMARY_SEPARATOR = ' · ';
</script>

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import { projectQueryOptions } from '#lib/api/projects.ts';
import QueryView from '#lib/components/feedback/query-view.svelte';
import type { HeaderAction } from '#lib/components/page/header-actions.ts';
import ResourceCardGrid from '#lib/components/resource/resource-card-grid.svelte';
import ResourceListEmpty from '#lib/components/resource/resource-list-empty.svelte';
import ResourceListPage from '#lib/components/resource/resource-list-page.svelte';
import IconButton from '#lib/components/ui/icon-button.svelte';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import EnvironmentCard from '#lib/features/environments/components/environment-card.svelte';
import { projectVariablesHref } from '#lib/features/environments/lib/environment-routes.ts';
import { ProjectEnvironments } from '#lib/features/environments/state/project-environments.svelte.ts';
import { useProjectPane } from '#lib/features/environments/state/project-pane.svelte.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import ExportProjectModal from '#lib/features/projects/components/export-project-modal.svelte';
import ProjectModal from '#lib/features/projects/components/project-modal.svelte';
import { EXPORT_PROJECT_PERMISSIONS } from '#lib/features/projects/lib/project-transfer.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';
import { matchesSearch, pluralize } from '#lib/utils/text.ts';
import Download from '~icons/keyline-icons/download-two-tone';
import Plus from '~icons/keyline-icons/plus-two-tone';
import SettingsIcon from '~icons/keyline-icons/settings-two-tone';
import Variable from '~icons/keyline-icons/variable-two-tone';

let { projectId }: { projectId: string } = $props();

useProjectPane(() => ({ projectId }));

const permission = getOrganizationPermission();
const projectQuery = createQuery(() => projectQueryOptions(projectId));
const environments = new ProjectEnvironments(() => ({
	projectId,
	environmentId: null,
}));
const project = $derived(projectQuery.data);
let search = $state('');
const shown = $derived(
	environments.all.filter(({ name, description }) =>
		matchesSearch(search.trim(), [name, description])
	)
);
const summary = $derived(
	[pluralize(environments.all.length, 'environment'), project?.description]
		.filter(Boolean)
		.join(SUMMARY_SEPARATOR)
);
const actions: readonly HeaderAction[] = $derived([
	{
		id: 'variables',
		label: 'Shared variables',
		icon: Variable,
		visible: permission.can({ env_vars: ['read'] }),
		href: projectVariablesHref(projectId),
	},
	{
		id: 'export',
		label: 'Export',
		icon: Download,
		visible: EXPORT_PROJECT_PERMISSIONS.every(permission.can),
		onSelect: () => {
			void modals.open(ExportProjectModal, { projectId });
		},
	},
	{
		id: 'create',
		kind: 'primary',
		label: 'New environment',
		icon: Plus,
		visible: environments.canWrite,
		onSelect: environments.openCreate,
	},
]);
</script>

<svelte:head>
	<title>{project?.name ?? 'Project'} · Snapflow</title>
</svelte:head>

{#snippet titleControls()}
	{#if project && permission.can({ projects: ['write'] })}
		<IconButton
			size="sm"
			label="Project settings"
			icon={SettingsIcon}
			onclick={() => {
				void modals.open(ProjectModal, { project });
			}}
		/>
	{/if}
{/snippet}

<ResourceListPage
	breadcrumbs={[
		{ label: 'Projects', href: resolvePath(Path.PROJECTS) },
		{ label: project?.name ?? 'Project' },
	]}
	{titleControls}
	{summary}
	{actions}
	search={{
		value: search,
		onChange: (value) => (search = value),
		placeholder: SEARCH_PLACEHOLDER,
	}}
>
	<QueryView
		query={environments.query}
		errorMessage="Couldn't load environments"
		loadingMessage="Loading environments"
	>
		{#if shown.length === 0}
			<ResourceListEmpty
				message="No environments yet"
				{search}
				resource="environments"
				onClear={() => {
					search = '';
				}}
			/>
		{:else}
			<ResourceCardGrid>
				{#each shown as environment (environment.id)}
					<EnvironmentCard
						{environment}
						href={environments.href(environment)}
						actions={environments.actions(environment)}
					/>
				{/each}
			</ResourceCardGrid>
		{/if}
	</QueryView>
</ResourceListPage>
