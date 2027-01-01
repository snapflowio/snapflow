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
	ApplicationSourceType,
	ComposeSourceType,
	DatabaseEngine,
} from '@snapflow/api-client';

interface NewServiceViewProps {
	projectId: string;
	environmentId: string;
}

const ENGINE_DESCRIPTION: Readonly<Record<DatabaseEngine, string>> = {
	[DatabaseEngine.Postgres]: 'SQL database with many extensions.',
	[DatabaseEngine.Mysql]: 'SQL database that many web frameworks use.',
	[DatabaseEngine.Mariadb]: 'Open source database that grew out of MySQL.',
	[DatabaseEngine.Mongo]: 'Document database for JSON-like records.',
	[DatabaseEngine.Redis]: 'In-memory store for caches, queues and sessions.',
	[DatabaseEngine.Libsql]: 'SQLite as a server, with HTTP access.',
};
</script>

<script lang="ts">
import type { IconComponent } from '#lib/components/icons/icon-component.ts';
import {
	NEW_APPLICATION_SOURCES,
	type NewApplicationSource,
} from '#lib/features/applications/lib/new-application-source.ts';
import {
	NEW_COMPOSE_SOURCES,
	type NewComposeSource,
} from '#lib/features/compose/lib/new-compose-source.ts';
import NewServicePage from '#lib/features/environments/components/new-service-page.svelte';
import {
	newApplicationHref,
	newComposeHref,
	newDatabaseHref,
	newDockerImageHref,
} from '#lib/features/environments/lib/environment-routes.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import { newEnvironmentSandboxHref } from '#lib/features/sandboxes/lib/sandbox-routes.ts';
import {
	DATABASE_ENGINE_ICON,
	DATABASE_ENGINE_LABEL,
	DATABASE_ENGINES,
} from '#lib/features/services/lib/database-engine.ts';
import FeaturedTemplatesSection from '#lib/features/templates/components/featured-templates-section.svelte';
import { TEMPLATE_READ_PERMISSION } from '#lib/features/templates/lib/template-gallery.ts';
import AppWindowTerminal from '~icons/keyline-icons/app-window-terminal-two-tone';
import Box from '~icons/keyline-icons/box-two-tone';
import CircuitBoard from '~icons/keyline-icons/circuit-board-two-tone';
import FileCode from '~icons/keyline-icons/file-code-two-tone';
import FileZip from '~icons/keyline-icons/file-zip-two-tone';
import GitBranch from '~icons/keyline-icons/git-branch-two-tone';
import NewServiceGroup from './new-service-group.svelte';
import NewServiceOption from './new-service-option.svelte';

let { projectId, environmentId }: NewServiceViewProps = $props();

const permission = getOrganizationPermission();
</script>

{#snippet newApplication(source: NewApplicationSource, icon: IconComponent)}
	<NewServiceOption
		title={NEW_APPLICATION_SOURCES[source].title}
		description={NEW_APPLICATION_SOURCES[source].description}
		tile={{ icon }}
		href={newApplicationHref(projectId, environmentId, source)}
	/>
{/snippet}

{#snippet newCompose(source: NewComposeSource, icon: IconComponent)}
	<NewServiceOption
		title={NEW_COMPOSE_SOURCES[source].title}
		description={NEW_COMPOSE_SOURCES[source].description}
		tile={{ icon }}
		href={newComposeHref(projectId, environmentId, source)}
	/>
{/snippet}

<NewServicePage
	{projectId}
	{environmentId}
	description="Choose what to run in this environment."
>
	<NewServiceGroup title="Apps and containers">
		{@render newApplication(ApplicationSourceType.Github, GitBranch)}
		<NewServiceOption
			tile={{ icon: Box }}
			title="Docker image"
			description="Deploy an image from Docker Hub or another registry."
			href={newDockerImageHref(projectId, environmentId)}
		/>
		{@render newApplication(ApplicationSourceType.Dockerfile, FileCode)}
		{@render newApplication(ApplicationSourceType.Drop, FileZip)}
		{@render newCompose(ComposeSourceType.Raw, CircuitBoard)}
		{@render newCompose(ComposeSourceType.Github, GitBranch)}
	</NewServiceGroup>
	<NewServiceGroup title="Databases">
		{#each DATABASE_ENGINES as engine (engine)}
			<NewServiceOption
				tile={{ icon: DATABASE_ENGINE_ICON[engine], bare: true }}
				title={DATABASE_ENGINE_LABEL[engine]}
				description={ENGINE_DESCRIPTION[engine]}
				href={newDatabaseHref(projectId, environmentId, engine)}
			/>
		{/each}
	</NewServiceGroup>
	{#if permission.can(TEMPLATE_READ_PERMISSION)}
		<FeaturedTemplatesSection {projectId} {environmentId} />
	{/if}
	{#if permission.can({ sandboxes: ['write'] })}
		<NewServiceGroup title="Sandboxes">
			<NewServiceOption
				tile={{ icon: AppWindowTerminal }}
				title="Sandbox"
				description="An isolated machine for agents, tests or a quick look around."
				href={newEnvironmentSandboxHref({
					project: projectId,
					environment: environmentId,
				})}
			/>
		</NewServiceGroup>
	{/if}
</NewServicePage>
