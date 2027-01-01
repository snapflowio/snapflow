<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
// biome-ignore lint/suspicious/noTemplateCurlyInString: dotenv reference syntax, not a template
const ENVIRONMENT_ENV_REFERENCE = 'API_URL=${{environment.API_URL}}';
const TITLE = 'Environment variables';

interface EnvironmentVariablesViewProps {
	projectId: string;
	environmentId: string;
}
</script>

<script lang="ts">
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	environmentQueryOptions,
	updateEnvironmentMutationOptions,
} from '#lib/api/environments.ts';
import { projectQueryOptions } from '#lib/api/projects.ts';
import SharedVariablesPage from '#lib/features/environments/components/shared-variables-page.svelte';
import {
	environmentHref,
	projectHref,
} from '#lib/features/environments/lib/environment-routes.ts';
import { useEnvironmentPane } from '#lib/features/environments/state/project-pane.svelte.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import Folder from '~icons/keyline-icons/folder-two-tone';

let { projectId, environmentId }: EnvironmentVariablesViewProps = $props();

useEnvironmentPane(() => ({ projectId, environmentId }));

const permission = getOrganizationPermission();
const projectQuery = createQuery(() => projectQueryOptions(projectId));
const environmentQuery = createQuery(() =>
	environmentQueryOptions(environmentId)
);
const updateEnvironment = createMutation(() =>
	updateEnvironmentMutationOptions()
);
const environment = $derived(environmentQuery.data);

async function save(env: string, expectedEnv: string): Promise<void> {
	if (!environment) return;
	await updateEnvironment.mutateAsync({
		environment,
		body: { env, expectedEnv },
	});
}
</script>

<SharedVariablesPage
	title={TITLE}
	breadcrumbs={[
		{
			label: projectQuery.data?.name ?? 'Project',
			href: projectHref(projectId),
			icon: Folder,
		},
		{
			label: environment?.name ?? 'Environment',
			href: environmentHref(projectId, environmentId),
		},
		{ label: TITLE },
	]}
	description="Shared by every service in this environment and by new sandboxes."
	reference={ENVIRONMENT_ENV_REFERENCE}
	query={environmentQuery}
	value={environment?.env}
	references={{ project: projectQuery.data?.env }}
	canWrite={permission.can({ environments: ['write'], env_vars: ['write'] })}
	onSave={save}
/>
