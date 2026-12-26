<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { ContainerRestartPolicyKind } from '@snapflow/api-client';
import { revalidateLogic } from '@tanstack/svelte-form';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import FormCard from '#lib/components/form/form-card.svelte';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import {
	RESTART_POLICY_OPTIONS,
	restartPolicyFormSchema,
	restartPolicyFormValues,
	restartPolicyFromForm,
} from '#lib/features/services/lib/forms/health-check-form.ts';
import {
	APPLIES_ON_RELOAD_NOTE,
	type ServiceSettingsSectionProps,
} from '#lib/features/services/lib/service-settings.ts';

let { settings, canWrite, onSave }: ServiceSettingsSectionProps = $props();

const form = createAppForm(() => ({
	defaultValues: restartPolicyFormValues(settings.restartPolicy),
	validationLogic: revalidateLogic(),
	validators: { onDynamic: restartPolicyFormSchema },
	onSubmit: async ({ value, formApi }) => {
		const saved = await submitMutation(() =>
			onSave({ restartPolicy: restartPolicyFromForm(value) })
		);
		if (saved) formApi.reset(value);
	},
}));
</script>

<form.AppForm>
	<FormCard
		title="Restart policy"
		description="What happens when the container exits by itself."
		footerNote={APPLIES_ON_RELOAD_NOTE}
		canSave={canWrite}
		onsubmit={formSubmitHandler(form)}
	>
		<SettingsRows>
			<form.AppField name="kind">
				{#snippet children(field)}
					<field.SelectField
						label="Restart"
						options={RESTART_POLICY_OPTIONS}
						hint={RESTART_POLICY_OPTIONS.find(
							({ value }) => value === field.state.value
						)?.hint}
					/>
				{/snippet}
			</form.AppField>
			<form.Subscribe selector={(state) => state.values.kind}>
				{#snippet children(kind)}
					{#if kind !== ContainerRestartPolicyKind.Never}
						<form.AppField name="maxRetries">
							{#snippet children(field)}
								<field.TextField
									label="Maximum restarts"
									width="short"
									inputmode="numeric"
									placeholder="No limit"
								/>
							{/snippet}
						</form.AppField>
						{#if kind === ContainerRestartPolicyKind.OnFailure}
							<form.AppField name="exitCodes">
								{#snippet children(field)}
									<field.TextField
										label="Exit codes"
										width="medium"
										placeholder="Any error code"
										autocomplete="off"
										hint="Restart only for these codes, separated by commas."
									/>
								{/snippet}
							</form.AppField>
						{/if}
					{/if}
				{/snippet}
			</form.Subscribe>
		</SettingsRows>
	</FormCard>
</form.AppForm>
