<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
interface NewDockerApplicationViewProps {
	projectId: string;
	environmentId: string;
}

const APP_NAME_HINT =
	'The address of the service on the environment network. A random suffix is added.';
const IMAGE_HINT =
	'Images from a registry in your organization use its saved login. You can add other credentials under General.';
</script>

<script lang="ts">
import { appNameBase } from '@snapflow/schemas/service/utils/app-name.util';
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation } from '@tanstack/svelte-query';
import {
	createApplicationMutationOptions,
	saveDockerSourceMutationOptions,
} from '#lib/api/applications.ts';
import SectionCard from '#lib/components/detail/section-card.svelte';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import FieldGrid from '#lib/components/form/field-grid.svelte';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import { newDockerApplicationFormSchema } from '#lib/features/applications/lib/application-forms.ts';
import { FREE_DOMAIN_FIELD } from '#lib/features/domains/lib/domain-form.ts';
import NewServicePage from '#lib/features/environments/components/new-service-page.svelte';
import { serviceHref } from '#lib/features/services/lib/navigation/service-routes.ts';
import { goto } from '$app/navigation';

let { projectId, environmentId }: NewDockerApplicationViewProps = $props();

let createdId = $state('');
const create = createMutation(() => createApplicationMutationOptions());
const saveSource = createMutation(() =>
	saveDockerSourceMutationOptions(createdId)
);

const form = createAppForm(() => ({
	defaultValues: {
		dockerImage: '',
		name: '',
		appName: '',
		description: '',
		generateDomain: false,
	},
	validationLogic: revalidateLogic(),
	validators: { onDynamic: newDockerApplicationFormSchema },
	onSubmit: async ({ value }) => {
		await submitMutation(async () => {
			const application = await create.mutateAsync({
				environmentId,
				name: value.name.trim(),
				appName: value.appName.trim() || undefined,
				description: value.description.trim() || null,
				generateDomain: value.generateDomain,
			});
			createdId = application.id;
			await submitMutation(() =>
				saveSource.mutateAsync({ dockerImage: value.dockerImage.trim() })
			);
			await goto(serviceHref(application, projectId));
		});
	},
}));
const name = form.useSelector((state) => state.values.name);
</script>

<NewServicePage
	{projectId}
	{environmentId}
	title="Docker image"
	description="Deploy an existing image from Docker Hub or another OCI registry."
>
	<form.AppForm>
		<form
			novalidate
			class="w-full max-w-[920px]"
			onsubmit={formSubmitHandler(form)}
		>
			{#snippet footer()}
				<form.SubmitButton>Create application</form.SubmitButton>
			{/snippet}
			<SectionCard
				title="Application"
				description="The image to run and the name your team sees."
				{footer}
			>
				<form.AppField name="dockerImage">
					{#snippet children(field)}
						<field.TextField
							label="Image"
							monospace
							autocomplete="off"
							placeholder="nginx, ghcr.io/user/app:v1.2.3"
							hint={IMAGE_HINT}
						/>
					{/snippet}
				</form.AppField>
				<FieldGrid>
					<form.AppField name="name">
						{#snippet children(field)}
							<field.TextField
								label="Name"
								placeholder="Frontend"
								autocomplete="off"
							/>
						{/snippet}
					</form.AppField>
					<form.AppField name="appName">
						{#snippet children(field)}
							<field.TextField
								label="App name (optional)"
								monospace
								placeholder={name.current.trim()
									? appNameBase(name.current)
									: 'my-app'}
								autocomplete="off"
								hint={APP_NAME_HINT}
							/>
						{/snippet}
					</form.AppField>
				</FieldGrid>
				<form.AppField name="description">
					{#snippet children(field)}
						<field.TextareaField
							label="Description (optional)"
							placeholder="Description of your service..."
						/>
					{/snippet}
				</form.AppField>
				<form.AppField name="generateDomain">
					{#snippet children(field)}
						<field.SwitchField {...FREE_DOMAIN_FIELD} />
					{/snippet}
				</form.AppField>
			</SectionCard>
		</form>
	</form.AppForm>
</NewServicePage>
