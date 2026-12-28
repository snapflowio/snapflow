<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Application, Compose } from '@snapflow/api-client';
import type { SaveAutoDeploy } from '#lib/features/auto-deploy/lib/auto-deploy.ts';

interface AutoDeployCardProps {
	service: Application | Compose;
	canWrite: boolean;
	onSave: SaveAutoDeploy;
}
</script>

<script lang="ts">
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import FormCard from '#lib/components/form/form-card.svelte';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import {
	autoDeployFormSchema,
	CANCEL_PREVIOUS_OPTIONS,
	TRIGGER_TYPE_OPTIONS,
} from '#lib/features/auto-deploy/lib/auto-deploy.ts';
import { isGitSource } from '#lib/features/git-sources/lib/git-source.ts';

let { service, canWrite, onSave }: AutoDeployCardProps = $props();

const form = createAppForm(() => ({
	defaultValues: {
		autoDeploy: service.autoDeploy,
		triggerType: service.triggerType,
		cancelPreviousDeployments: service.cancelPreviousDeployments,
	},
	validators: { onSubmit: autoDeployFormSchema },
	onSubmit: async ({ value, formApi }) => {
		if (await submitMutation(() => onSave(value))) formApi.reset(value);
	},
}));
</script>

<form.AppForm>
	<FormCard
		title="Automatic deployments"
		description="Choose which pushes deploy this service."
		canSave={canWrite}
		onsubmit={formSubmitHandler(form)}
	>
		<SettingsRows>
			<form.AppField name="autoDeploy">
				{#snippet children(field)}
					<field.SwitchField
						label="Deploy on push"
						description="When this is off, pushes and the deploy webhook are ignored."
					/>
				{/snippet}
			</form.AppField>
			<form.Subscribe selector={(state) => state.values.autoDeploy}>
				{#snippet children(enabled)}
					{#if enabled}
						{#if isGitSource(service.sourceType)}
							<form.AppField name="triggerType">
								{#snippet children(field)}
									<field.SelectField
										label="Deploy when"
										options={TRIGGER_TYPE_OPTIONS}
										hint={TRIGGER_TYPE_OPTIONS.find(
											({ value }) => value === field.state.value
										)?.hint}
									/>
								{/snippet}
							</form.AppField>
						{/if}
						<form.AppField name="cancelPreviousDeployments">
							{#snippet children(field)}
								<field.SelectField
									label="When a newer push arrives"
									options={CANCEL_PREVIOUS_OPTIONS}
									hint={CANCEL_PREVIOUS_OPTIONS.find(
										({ value }) => value === field.state.value
									)?.hint}
								/>
							{/snippet}
						</form.AppField>
					{/if}
				{/snippet}
			</form.Subscribe>
		</SettingsRows>
	</FormCard>
</form.AppForm>
