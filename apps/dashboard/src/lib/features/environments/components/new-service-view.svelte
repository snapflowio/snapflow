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
	[DatabaseEngine.Postgres]:
		'Relational database with strong SQL support and many extensions.',
	[DatabaseEngine.Mysql]:
		'Relational database that many web frameworks and CMSs use.',
	[DatabaseEngine.Mariadb]:
		'Open source relational database that grew out of MySQL.',
	[DatabaseEngine.Mongo]:
		'Document database that stores flexible, JSON-like records.',
	[DatabaseEngine.Redis]:
		'In-memory store for caches, queues and sessions, saved to disk.',
	[DatabaseEngine.Libsql]:
		'SQLite as a server, with HTTP access and read replicas.',
};
</script>

<script lang="ts">
import { DATABASE_ENGINE_PROFILES } from '@snapflow/schemas/database/constants/database-engine.constants';
import SectionCard from '#lib/components/detail/section-card.svelte';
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
import Database from '~icons/keyline-icons/database-two-tone';
import FileCode from '~icons/keyline-icons/file-code-two-tone';
import FileZip from '~icons/keyline-icons/file-zip-two-tone';
import GitBranch from '~icons/keyline-icons/git-branch-two-tone';
import Globe from '~icons/keyline-icons/globe-two-tone';
import NewServiceOption from './new-service-option.svelte';

let { projectId, environmentId }: NewServiceViewProps = $props();

const permission = getOrganizationPermission();
</script>

{#snippet newApplication(source: NewApplicationSource, icon: IconComponent)}
	<NewServiceOption
		{...NEW_APPLICATION_SOURCES[source]}
		tile={{ icon }}
		href={newApplicationHref(projectId, environmentId, source)}
	/>
{/snippet}

{#snippet newCompose(source: NewComposeSource, icon: IconComponent)}
	<NewServiceOption
		{...NEW_COMPOSE_SOURCES[source]}
		tile={{ icon }}
		href={newComposeHref(projectId, environmentId, source)}
	/>
{/snippet}

<NewServicePage
	{projectId}
	{environmentId}
	description="Choose what to run in this environment."
>
	<SectionCard
		icon={Globe}
		title="Applications"
		description="Deploy an application to a marketplace machine."
	>
		<ul class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
			{@render newApplication(ApplicationSourceType.Github, GitBranch)}
			<NewServiceOption
				tile={{ icon: Box }}
				title="Docker image"
				source="Docker source"
				description="Deploy an existing image from Docker Hub or another OCI registry."
				href={newDockerImageHref(projectId, environmentId)}
			/>
			{@render newApplication(ApplicationSourceType.Dockerfile, FileCode)}
			{@render newApplication(ApplicationSourceType.Drop, FileZip)}
		</ul>
	</SectionCard>
	<SectionCard
		icon={CircuitBoard}
		title="Docker Compose"
		description="Run several containers together from one Compose file."
	>
		<ul class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
			{@render newCompose(ComposeSourceType.Raw, FileCode)}
			{@render newCompose(ComposeSourceType.Github, GitBranch)}
		</ul>
	</SectionCard>
	{#if permission.can(TEMPLATE_READ_PERMISSION)}
		<FeaturedTemplatesSection {projectId} {environmentId} />
	{/if}
	<SectionCard
		icon={Database}
		title="Databases"
		description="Run a database next to your applications, with its own data volume."
	>
		<ul class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
			{#each DATABASE_ENGINES as engine (engine)}
				<NewServiceOption
					tile={{ icon: DATABASE_ENGINE_ICON[engine], bare: true }}
					title={DATABASE_ENGINE_LABEL[engine]}
					source={DATABASE_ENGINE_PROFILES[engine].image}
					description={ENGINE_DESCRIPTION[engine]}
					href={newDatabaseHref(projectId, environmentId, engine)}
				/>
			{/each}
		</ul>
	</SectionCard>
	{#if permission.can({ sandboxes: ['write'] })}
		<SectionCard
			icon={AppWindowTerminal}
			title="Sandboxes"
			description="Start an isolated machine for agents, tests or a quick look around."
		>
			<ul class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
				<NewServiceOption
					tile={{ icon: AppWindowTerminal }}
					title="Sandbox"
					source="Snapshot or container image"
					description="A machine you control through the API, a terminal or SSH. It can join the environment network."
					href={newEnvironmentSandboxHref({
						project: projectId,
						environment: environmentId,
					})}
				/>
			</ul>
		</SectionCard>
	{/if}
</NewServicePage>
