<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const BUILD_ARGUMENTS_DESCRIPTION =
	'Values for the build only. A Dockerfile reads them with ARG, and they can stay visible in the image.';
const BUILD_SECRETS_DESCRIPTION =
	'Values for the build only that stay out of the image. A Dockerfile reads them with RUN --mount=type=secret.';
const BuildEnvTab = {
	Arguments: 'build-arguments',
	Secrets: 'build-secrets',
} as const;
const ENV_FILE_DESCRIPTION =
	'Writes the service variables to an .env file next to your Dockerfile during the build.';
const ENV_FILE_WARNING =
	'Values in the .env file can end up in the layers of the image.';
</script>

<script lang="ts">
import { ApplicationSourceType, BuildType } from '@snapflow/api-client';
import { createMutation } from '@tanstack/svelte-query';
import { saveApplicationEnvironmentMutationOptions } from '#lib/api/applications.ts';
import { useUnsavedChanges } from '#lib/components/settings/unsaved-changes.svelte.ts';
import Notice from '#lib/components/ui/notice.svelte';
import { builtFromDockerfile } from '#lib/features/applications/lib/application-build-form.ts';
import { getApplicationDetail } from '#lib/features/applications/state/application-detail.svelte.ts';
import type { EnvTab } from '#lib/features/services/components/env/env-card.svelte';
import EnvFileCard from '#lib/features/services/components/env/env-file-card.svelte';
import ServiceEnvCard from '#lib/features/services/components/env/service-env-card.svelte';
import ServicePageFrame from '#lib/features/services/components/service-page-frame.svelte';
import ServiceRecordContent from '#lib/features/services/components/service-record-content.svelte';
import { ServicePage } from '#lib/features/services/lib/navigation/service-routes.ts';
import { APPLIES_ON_DEPLOY_NOTE } from '#lib/features/services/lib/service-settings.ts';
import { getServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';
import { createServiceEnvEditor } from '#lib/features/services/state/service-env-editor.svelte.ts';

const detail = getServiceDetail();
const source = getApplicationDetail();
const save = createMutation(() =>
	saveApplicationEnvironmentMutationOptions(detail.serviceId)
);
const variables = createServiceEnvEditor({
	query: source.query,
	saved: ({ env }) => env,
	onSave: (env, expectedEnv) => save.mutateAsync({ env, expectedEnv }),
});
const buildArguments = createServiceEnvEditor({
	query: source.query,
	saved: ({ buildArgs }) => buildArgs,
	onSave: (buildArgs, expectedBuildArgs) =>
		save.mutateAsync({ buildArgs, expectedBuildArgs }),
});
const buildSecrets = createServiceEnvEditor({
	query: source.query,
	saved: (application) => application.buildSecrets,
	onSave: (secrets, expectedBuildSecrets) =>
		save.mutateAsync({ buildSecrets: secrets, expectedBuildSecrets }),
});
const editors = [variables, buildArguments, buildSecrets];
const buildTabs: readonly EnvTab[] = [
	{
		value: BuildEnvTab.Arguments,
		label: 'Build arguments',
		description: BUILD_ARGUMENTS_DESCRIPTION,
		note: APPLIES_ON_DEPLOY_NOTE,
		editor: buildArguments,
	},
	{
		value: BuildEnvTab.Secrets,
		label: 'Build secrets',
		description: BUILD_SECRETS_DESCRIPTION,
		note: APPLIES_ON_DEPLOY_NOTE,
		editor: buildSecrets,
	},
];

for (const editor of editors) {
	useUnsavedChanges(() => ({ dirty: editor.dirty, discard: editor.discard }));
}
</script>

<ServicePageFrame page={ServicePage.Environment}>
	<ServiceRecordContent detail={source}>
		{#snippet children(application)}
			{const built = $derived(
				application.sourceType !== ApplicationSourceType.Docker
			)}
			{const dockerfile = $derived(builtFromDockerfile(application))}
			<ServiceEnvCard
				{detail}
				editor={variables}
				buildTabs={built ? buildTabs : undefined}
			>
				{#if built && !dockerfile && application.buildType === BuildType.Static}
					<Notice
						announce={false}
						title="Static sites have no build."
						description="The build arguments and secrets are used once you choose another build type."
					/>
				{/if}
				{#if built && dockerfile}
					<EnvFileCard
						createEnvFile={application.createEnvFile}
						description={ENV_FILE_DESCRIPTION}
						warning={ENV_FILE_WARNING}
						readOnly={variables.readOnly}
						saving={save.isPending}
						onChange={(createEnvFile) => save.mutate({ createEnvFile })}
					/>
				{/if}
			</ServiceEnvCard>
		{/snippet}
	</ServiceRecordContent>
</ServicePageFrame>
