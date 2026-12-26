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

const FORM_APPLIES_NOTE = 'Port and path apply when a preview deploys again';
</script>

<script lang="ts">
import { APPLICATION_DEFAULTS } from '@snapflow/schemas/application/constants/application.constants';
import { revalidateLogic } from '@tanstack/svelte-form';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import FormCard from '#lib/components/form/form-card.svelte';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import SettingsNote from '#lib/components/settings/settings-note.svelte';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import { useUnsavedChanges } from '#lib/components/settings/unsaved-changes.svelte.ts';
import Notice from '#lib/components/ui/notice.svelte';
import { getApplicationDetail } from '#lib/features/applications/state/application-detail.svelte.ts';
import {
	previewSource,
	pullRequestTerms,
	supportsPullRequestLabels,
} from '#lib/features/previews/lib/preview.ts';
import {
	previewSettingsBody,
	previewSettingsFormSchema,
	previewSettingsFormValues,
} from '#lib/features/previews/lib/preview-settings-form.ts';
import { createPreviewEnvTabs } from '#lib/features/previews/state/preview-env-tabs.svelte.ts';
import EnvCard from '#lib/features/services/components/env/env-card.svelte';
import { getServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';

let { application }: { application: Application } = $props();

const service = getServiceDetail();
const detail = getApplicationDetail();
const envTabs = createPreviewEnvTabs(service, detail);

const form = createAppForm(() => ({
	defaultValues: previewSettingsFormValues(application),
	validationLogic: revalidateLogic(),
	validators: { onDynamic: previewSettingsFormSchema },
	onSubmit: async ({ value, formApi }) => {
		await submitMutation(async () => {
			const saved = await detail.save(previewSettingsBody(application, value));
			formApi.reset(previewSettingsFormValues(saved));
		});
	},
}));
const values = form.useSelector((state) => state.values);
const terms = $derived(pullRequestTerms(application));

for (const { editor } of envTabs) {
	useUnsavedChanges(() => ({ dirty: editor.dirty, discard: editor.discard }));
}
</script>

<form.AppForm>
	<FormCard
		title="Pull request previews"
		description={`${terms.manyTitle} into ${previewSource(application)?.branch} get a preview. It is deleted when the ${terms.one} closes. ${terms.manyTitle} from forks are never deployed. Previews do not attach volumes, only file mounts.`}
		footerNote={values.current.isPreviewDeploymentsActive
			? FORM_APPLIES_NOTE
			: undefined}
		canSave={service.canWrite}
		onsubmit={formSubmitHandler(form)}
	>
		<SettingsRows>
			<form.AppField name="isPreviewDeploymentsActive">
				{#snippet children(field)}
					<field.SwitchField label="Deploy pull requests" />
				{/snippet}
			</form.AppField>
			{#if values.current.isPreviewDeploymentsActive}
				<form.AppField name="previewRequireCollaboratorPermissions">
					{#snippet children(field)}
						<field.SwitchField
							label="Only authors with write access"
							description={`Skip ${terms.many} whose author can't write to the repository.`}
						/>
					{/snippet}
				</form.AppField>
				{#if supportsPullRequestLabels(application)}
					<form.AppField name="previewLabels">
						{#snippet children(field)}
							<field.TextField
								label="Required labels"
								autocomplete="off"
								spellcheck={false}
								placeholder="preview, staging"
								hint={`A ${terms.one} needs one of them. Separate them with commas. Empty accepts all.`}
							/>
						{/snippet}
					</form.AppField>
				{/if}
				<form.AppField name="previewLimit">
					{#snippet children(field)}
						<field.TextField
							label="Limit"
							width="short"
							inputmode="numeric"
							placeholder={String(APPLICATION_DEFAULTS.PREVIEW_LIMIT)}
							hint="The most previews that exist at the same time."
						/>
					{/snippet}
				</form.AppField>
			{/if}
		</SettingsRows>
		{#if values.current.isPreviewDeploymentsActive}
			<SettingsRows title="Address">
				<form.AppField name="previewPort">
					{#snippet children(field)}
						<field.TextField
							label="Container port"
							width="short"
							inputmode="numeric"
							placeholder={String(APPLICATION_DEFAULTS.PREVIEW_PORT)}
							hint="The port the application listens on."
						/>
					{/snippet}
				</form.AppField>
				<form.AppField name="previewPath">
					{#snippet children(field)}
						<field.TextField
							label="Path (optional)"
							width="medium"
							autocomplete="off"
							placeholder={APPLICATION_DEFAULTS.PREVIEW_PATH}
							hint="Only requests under this path reach the preview."
						/>
					{/snippet}
				</form.AppField>
				<form.AppField name="previewHttps">
					{#snippet children(field)}
						<field.SwitchField
							label="HTTPS"
							description="Redirect plain HTTP to HTTPS."
						/>
					{/snippet}
				</form.AppField>
			</SettingsRows>
			<SettingsRows title="Network">
				<form.AppField name="previewJoinsEnvironmentNetwork">
					{#snippet children(field)}
						<field.SwitchField
							label="Join the environment network"
							description="Let previews reach the other services of this environment."
						/>
					{/snippet}
				</form.AppField>
				{#if values.current.previewJoinsEnvironmentNetwork}
					<SettingsNote>
						<Notice
							tone="warning"
							title="Code that nobody reviewed yet can reach your other services."
							description="This includes the databases of this environment and their data."
						/>
					</SettingsNote>
				{/if}
			</SettingsRows>
		{/if}
	</FormCard>
</form.AppForm>
{#if service.canReadEnv}
	<EnvCard
		title="Variables and secrets"
		tabs={envTabs}
		references={service.envReferences}
	/>
{/if}
