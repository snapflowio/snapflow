<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { startCommandField } from '@snapflow/schemas/service/fields/start-command.field';
import * as z from 'zod';

const commandFormSchema = z.object({
	command: startCommandField,
	args: startCommandField,
});
</script>

<script lang="ts">
import { revalidateLogic } from '@tanstack/svelte-form';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import FormCard from '#lib/components/form/form-card.svelte';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import {
	ARGUMENT_ROWS,
	ARGUMENTS_HINT,
	formatArguments,
	parseArguments,
} from '#lib/features/services/lib/forms/container-arguments.ts';
import {
	APPLIES_ON_RELOAD_NOTE,
	type ServiceCommandSectionProps,
} from '#lib/features/services/lib/service-settings.ts';

let { settings, canWrite, onSave }: ServiceCommandSectionProps = $props();

const form = createAppForm(() => ({
	defaultValues: {
		command: settings.command ?? '',
		args: formatArguments(settings.args),
	},
	validationLogic: revalidateLogic(),
	validators: { onDynamic: commandFormSchema },
	onSubmit: async ({ value, formApi }) => {
		const saved = await submitMutation(() =>
			onSave({
				command: value.command.trim() || null,
				args: parseArguments(value.args),
			})
		);
		if (saved) formApi.reset(value);
	},
}));
</script>

<form.AppForm>
	<FormCard
		title="Run command"
		description="Start the container with your own command."
		footerNote={APPLIES_ON_RELOAD_NOTE}
		canSave={canWrite}
		onsubmit={formSubmitHandler(form)}
	>
		<SettingsRows>
			<form.AppField name="command">
				{#snippet children(field)}
					<field.TextField
						label="Command"
						monospace
						placeholder="node server.js"
						autocomplete="off"
						hint="Replaces the entrypoint of the image. Leave it empty to keep the image's own."
					/>
				{/snippet}
			</form.AppField>
			<form.AppField name="args">
				{#snippet children(field)}
					<field.TextareaField
						label="Arguments (optional)"
						monospace
						rows={ARGUMENT_ROWS}
						placeholder={'-c "echo Hello world"'}
						hint={ARGUMENTS_HINT}
					/>
				{/snippet}
			</form.AppField>
		</SettingsRows>
	</FormCard>
</form.AppForm>
