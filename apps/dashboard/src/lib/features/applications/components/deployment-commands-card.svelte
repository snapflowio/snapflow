<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { DEPLOYMENT_COMMAND_LIMITS } from '@snapflow/schemas/service/constants/deployment-command.constants';
import * as z from 'zod';

const COMMAND_ROWS = 2;
const commandText = z
	.string()
	.trim()
	.max(DEPLOYMENT_COMMAND_LIMITS.MAXIMUM_LENGTH);
const deploymentCommandsSchema = z.object({
	preDeployCommand: commandText,
	postDeployCommand: commandText,
});
</script>

<script lang="ts">
import type { Application, UpdateApplication } from '@snapflow/api-client';
import { revalidateLogic } from '@tanstack/svelte-form';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import FormCard from '#lib/components/form/form-card.svelte';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import { APPLIES_ON_DEPLOY_NOTE } from '#lib/features/services/lib/service-settings.ts';

interface DeploymentCommandsCardProps {
	application: Application;
	canWrite: boolean;
	onSave: (change: UpdateApplication) => Promise<unknown>;
}

let { application, canWrite, onSave }: DeploymentCommandsCardProps = $props();

const form = createAppForm(() => ({
	defaultValues: {
		preDeployCommand: application.preDeployCommand ?? '',
		postDeployCommand: application.postDeployCommand ?? '',
	},
	validationLogic: revalidateLogic(),
	validators: { onDynamic: deploymentCommandsSchema },
	onSubmit: async ({ value, formApi }) => {
		const saved = await submitMutation(() =>
			onSave({
				preDeployCommand: value.preDeployCommand.trim() || null,
				postDeployCommand: value.postDeployCommand.trim() || null,
			})
		);
		if (saved) formApi.reset(value);
	},
}));
</script>

<form.AppForm>
	<FormCard
		title="Deployment commands"
		description="Run once in the new version on every deploy. If the first command fails, the deployment fails."
		footerNote={APPLIES_ON_DEPLOY_NOTE}
		canSave={canWrite}
		onsubmit={formSubmitHandler(form)}
	>
		<SettingsRows>
			<form.AppField name="preDeployCommand">
				{#snippet children(field)}
					<field.TextareaField
						label="Before traffic switches (optional)"
						monospace
						rows={COMMAND_ROWS}
						placeholder="php artisan migrate --force"
					/>
				{/snippet}
			</form.AppField>
			<form.AppField name="postDeployCommand">
				{#snippet children(field)}
					<field.TextareaField
						label="After the deployment (optional)"
						monospace
						rows={COMMAND_ROWS}
						placeholder="php artisan cache:warm"
					/>
				{/snippet}
			</form.AppField>
		</SettingsRows>
	</FormCard>
</form.AppForm>
