<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Application } from '@snapflow/api-client';

interface ApplicationBuildCardProps {
	application: Application;
	canWrite: boolean;
}
</script>

<script lang="ts">
import { ApplicationSourceType, BuildType } from '@snapflow/api-client';
import { APPLICATION_DEFAULTS } from '@snapflow/schemas/application/constants/application.constants';
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation } from '@tanstack/svelte-query';
import { watch } from 'runed';
import { saveApplicationBuildMutationOptions } from '#lib/api/applications.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import FormCard from '#lib/components/form/form-card.svelte';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import RepositoryDockerfileHint from '#lib/features/applications/components/repository-dockerfile-hint.svelte';
import {
	applicationBuildBody,
	applicationBuildFormSchema,
	applicationBuildFormValues,
	BUILD_TYPE_OPTIONS,
	publishesDirectory,
	unusedBuildFields,
} from '#lib/features/applications/lib/application-build-form.ts';
import { recoverFocus } from '#lib/features/services/lib/recover-focus.ts';
import { APPLIES_ON_DEPLOY_NOTE } from '#lib/features/services/lib/service-settings.ts';

let { application, canWrite }: ApplicationBuildCardProps = $props();

const buildTypeId = $props.id();

const save = createMutation(() =>
	saveApplicationBuildMutationOptions(application.id)
);
const form = createAppForm(() => ({
	defaultValues: applicationBuildFormValues(application),
	validationLogic: revalidateLogic(),
	validators: { onDynamic: applicationBuildFormSchema },
	onSubmit: async ({ value, formApi }) => {
		const saved = await submitMutation(() =>
			save.mutateAsync(applicationBuildBody(value))
		);
		if (saved) formApi.reset(value);
	},
}));
const values = form.useSelector((state) => state.values);
const inlineDockerfile = $derived(
	application.sourceType === ApplicationSourceType.Dockerfile
);
const buildType = $derived(
	inlineDockerfile ? BuildType.Dockerfile : values.current.buildType
);
const staticSite = $derived(buildType === BuildType.Static);
const servesPage = $derived(
	staticSite ||
		(buildType === BuildType.Nixpacks && values.current.publishDirectory !== '')
);

watch([() => buildType, () => inlineDockerfile], () => {
	for (const field of unusedBuildFields(buildType, inlineDockerfile)) {
		form.resetField(field);
	}
});
</script>

<form.AppForm>
	<FormCard
		title="Build"
		description={inlineDockerfile
			? 'How Snapflow builds your Dockerfile.'
			: 'How Snapflow turns your source into an image.'}
		footerNote={APPLIES_ON_DEPLOY_NOTE}
		canSave={canWrite}
		onsubmit={formSubmitHandler(form)}
	>
		<SettingsRows>
			{#if !inlineDockerfile}
				<form.AppField name="buildType">
					{#snippet children(field)}
						<field.SelectField
							id={buildTypeId}
							label="Build type"
							options={BUILD_TYPE_OPTIONS}
						/>
					{/snippet}
				</form.AppField>
			{/if}
			{#if canWrite && buildType !== BuildType.Dockerfile}
				<RepositoryDockerfileHint
					{application}
					onUse={() => {
						form.setFieldValue('buildType', BuildType.Dockerfile);
						void recoverFocus(() => document.getElementById(buildTypeId));
					}}
				/>
			{/if}
			{#if buildType === BuildType.Dockerfile}
				{#if !inlineDockerfile}
					<form.AppField name="dockerfile">
						{#snippet children(field)}
							<field.TextField
								label="Dockerfile path"
								monospace
								autocomplete="off"
								placeholder={APPLICATION_DEFAULTS.DOCKERFILE}
								hint="Relative to the build path."
							/>
						{/snippet}
					</form.AppField>
					<form.AppField name="dockerContextPath">
						{#snippet children(field)}
							<field.TextField
								label="Build context (optional)"
								monospace
								autocomplete="off"
								placeholder="."
								hint="Relative to the root of the source. Empty uses the directory of the Dockerfile."
							/>
						{/snippet}
					</form.AppField>
				{/if}
				<form.AppField name="dockerBuildStage">
					{#snippet children(field)}
						<field.TextField
							label="Build stage (optional)"
							monospace
							autocomplete="off"
							placeholder="production"
							hint="Empty builds the last stage."
						/>
					{/snippet}
				</form.AppField>
			{:else if publishesDirectory(buildType)}
				<form.AppField name="publishDirectory">
					{#snippet children(field)}
						<field.TextField
							label={staticSite
								? 'Publish directory'
								: 'Publish directory (optional)'}
							monospace
							autocomplete="off"
							placeholder="dist"
							hint={staticSite
								? 'The directory to serve, relative to the build path. Empty serves the build path.'
								: 'Serves this directory as a static site after the build. Leave it empty when your app runs its own server.'}
						/>
					{/snippet}
				</form.AppField>
			{/if}
			{#if servesPage}
				<form.AppField name="isStaticSpa">
					{#snippet children(field)}
						<field.SwitchField
							label="Single-page app"
							description="Serves index.html for paths without a file."
						/>
					{/snippet}
				</form.AppField>
			{/if}
			<form.AppField name="cleanCache">
				{#snippet children(field)}
					<field.SwitchField
						label="Clean cache"
						description="Builds without the cache of earlier builds. Every build takes longer while this is on."
					/>
				{/snippet}
			</form.AppField>
		</SettingsRows>
	</FormCard>
</form.AppForm>
