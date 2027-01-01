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
const PROJECT_ENV_REFERENCE = 'DATABASE_URL=${{project.DATABASE_URL}}';
const TITLE = 'Project variables';

interface ProjectVariablesViewProps {
	projectId: string;
}
</script>

<script lang="ts">
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	projectQueryOptions,
	updateProjectEnvMutationOptions,
} from '#lib/api/projects.ts';
import SharedVariablesPage from '#lib/features/environments/components/shared-variables-page.svelte';
import { projectHref } from '#lib/features/environments/lib/environment-routes.ts';
import { useProjectPane } from '#lib/features/environments/state/project-pane.svelte.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import Folder from '~icons/keyline-icons/folder-two-tone';

let { projectId }: ProjectVariablesViewProps = $props();

useProjectPane(() => ({ projectId }));

const permission = getOrganizationPermission();
const projectQuery = createQuery(() => projectQueryOptions(projectId));
const saveEnv = createMutation(() => updateProjectEnvMutationOptions());
</script>

<SharedVariablesPage
	title={TITLE}
	breadcrumbs={[
		{
			label: projectQuery.data?.name ?? 'Project',
			href: projectHref(projectId),
			icon: Folder,
		},
		{ label: TITLE },
	]}
	description="Shared by every service of this project and by new sandboxes."
	reference={PROJECT_ENV_REFERENCE}
	query={projectQuery}
	value={projectQuery.data?.env}
	canWrite={permission.can({ projects: ['write'], env_vars: ['write'] })}
	onSave={(env, expectedEnv) =>
		saveEnv.mutateAsync({ project: { id: projectId }, env, expectedEnv })}
/>
