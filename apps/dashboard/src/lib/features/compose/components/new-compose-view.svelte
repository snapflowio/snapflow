<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { NewComposeSource } from '#lib/features/compose/lib/new-compose-source.ts';

interface NewComposeViewProps {
	projectId: string;
	environmentId: string;
	source: NewComposeSource;
}
</script>

<script lang="ts">
import { createMutation } from '@tanstack/svelte-query';
import { createComposeMutationOptions } from '#lib/api/compose.ts';
import { NEW_COMPOSE_SOURCES } from '#lib/features/compose/lib/new-compose-source.ts';
import NewServiceForm, {
	type NewServiceIdentity,
} from '#lib/features/environments/components/new-service-form.svelte';
import NewServicePage from '#lib/features/environments/components/new-service-page.svelte';
import { SOURCE_PARAM } from '#lib/features/git-sources/lib/git-source.ts';
import {
	ServicePage,
	servicePageHref,
} from '#lib/features/services/lib/navigation/service-routes.ts';
import { goto } from '$app/navigation';

let { projectId, environmentId, source }: NewComposeViewProps = $props();

const create = createMutation(() => createComposeMutationOptions());

async function createService(identity: NewServiceIdentity): Promise<void> {
	const service = await create.mutateAsync({ environmentId, ...identity });
	const params = new URLSearchParams({ [SOURCE_PARAM]: source });
	await goto(
		`${servicePageHref(service, projectId, ServicePage.General)}?${params}`
	);
}
</script>

<NewServicePage
	{projectId}
	{environmentId}
	title={NEW_COMPOSE_SOURCES[source].title}
	description={NEW_COMPOSE_SOURCES[source].description}
>
	<NewServiceForm
		title="Project"
		description="Name the project. You add its Compose file on the next page."
		submitLabel="Create project"
		onCreate={createService}
	/>
</NewServicePage>
