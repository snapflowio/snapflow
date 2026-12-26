<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { NewApplicationSource } from '#lib/features/applications/lib/new-application-source.ts';

interface NewApplicationViewProps {
	projectId: string;
	environmentId: string;
	source: NewApplicationSource;
}
</script>

<script lang="ts">
import { createMutation } from '@tanstack/svelte-query';
import { createApplicationMutationOptions } from '#lib/api/applications.ts';
import { NEW_APPLICATION_SOURCES } from '#lib/features/applications/lib/new-application-source.ts';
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

let { projectId, environmentId, source }: NewApplicationViewProps = $props();

const create = createMutation(() => createApplicationMutationOptions());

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
	title={NEW_APPLICATION_SOURCES[source].title}
	description={NEW_APPLICATION_SOURCES[source].description}
>
	<NewServiceForm
		title="Application"
		description="Name the application. You set up its source on the next page."
		submitLabel="Create application"
		offersDomain
		onCreate={createService}
	/>
</NewServicePage>
