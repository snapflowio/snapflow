<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ServiceSettingsSectionProps } from '#lib/features/services/lib/service-settings.ts';

interface ServiceHealthCheckSectionProps extends ServiceSettingsSectionProps {
	suggestedPort: number | undefined;
}
</script>

<script lang="ts">
import { revalidateLogic } from '@tanstack/svelte-form';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import FormCard from '#lib/components/form/form-card.svelte';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import { seconds } from '#lib/components/form/unit-adornments.svelte';
import SettingsNote from '#lib/components/settings/settings-note.svelte';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import {
	automaticCheckNote,
	HEALTH_CHECK_TYPE_OPTIONS,
	HealthCheckType,
	healthCheckFormSchema,
	healthCheckFormValues,
	healthCheckFromForm,
} from '#lib/features/services/lib/forms/health-check-form.ts';
import { APPLIES_ON_RELOAD_NOTE } from '#lib/features/services/lib/service-settings.ts';

let {
	settings,
	canWrite,
	onSave,
	suggestedPort,
}: ServiceHealthCheckSectionProps = $props();

const form = createAppForm(() => ({
	defaultValues: healthCheckFormValues(settings.healthCheck, suggestedPort),
	validationLogic: revalidateLogic(),
	validators: { onDynamic: healthCheckFormSchema },
	onSubmit: async ({ value, formApi }) => {
		const saved = await submitMutation(() =>
			onSave({ healthCheck: healthCheckFromForm(value) })
		);
		if (saved) formApi.reset(value);
	},
}));
</script>

<form.AppForm>
	<FormCard
		title="Health check"
		description="A new version gets traffic only once this check passes. If it never passes, the previous version keeps running. Later failures mark the service unhealthy, they don't restart it."
		footerNote={APPLIES_ON_RELOAD_NOTE}
		canSave={canWrite}
		onsubmit={formSubmitHandler(form)}
	>
		<form.Subscribe selector={(state) => state.values.type}>
			{#snippet children(type)}
				<SettingsRows>
					<form.AppField name="type">
						{#snippet children(field)}
							<field.SelectField
								label="Check with"
								options={HEALTH_CHECK_TYPE_OPTIONS}
							/>
						{/snippet}
					</form.AppField>
					{#if type === HealthCheckType.Automatic}
						<SettingsNote>
							<p class="text-pretty text-(--text-muted) text-sm">
								{automaticCheckNote(suggestedPort)}
							</p>
						</SettingsNote>
					{/if}
					{#if type === HealthCheckType.Command}
						<form.AppField name="command">
							{#snippet children(field)}
								<field.TextField
									label="Command"
									monospace
									autocomplete="off"
									placeholder="pg_isready -U postgres"
									hint="Runs inside the container. Exit code 0 means healthy."
								/>
							{/snippet}
						</form.AppField>
					{/if}
					{#if type === HealthCheckType.Http}
						<form.AppField name="path">
							{#snippet children(field)}
								<field.TextField
									label="Path"
									monospace
									autocomplete="off"
									placeholder="/health"
								/>
							{/snippet}
						</form.AppField>
					{/if}
					{#if type === HealthCheckType.Http || type === HealthCheckType.Tcp}
						<form.AppField name="port">
							{#snippet children(field)}
								<field.TextField
									label="Port"
									width="short"
									inputmode="numeric"
									placeholder="3000"
									hint="The port the service listens on inside the container."
								/>
							{/snippet}
						</form.AppField>
					{/if}
					{#if type === HealthCheckType.Http}
						<form.AppField name="expectStatus">
							{#snippet children(field)}
								<field.TextField
									label="Expected status"
									width="short"
									inputmode="numeric"
									placeholder="Any"
									hint="Leave empty to accept any answer below 500, including redirects."
								/>
							{/snippet}
						</form.AppField>
					{/if}
				</SettingsRows>
				{#if type !== HealthCheckType.Automatic}
					<SettingsRows title="Timing">
						<form.AppField name="intervalSeconds">
							{#snippet children(field)}
								<field.TextField
									label="Interval"
									width="medium"
									inputmode="numeric"
									endAdornment={seconds}
									hint="Time between two checks."
								/>
							{/snippet}
						</form.AppField>
						<form.AppField name="timeoutSeconds">
							{#snippet children(field)}
								<field.TextField
									label="Timeout"
									width="medium"
									inputmode="numeric"
									endAdornment={seconds}
									hint="A slower answer counts as a failure."
								/>
							{/snippet}
						</form.AppField>
						<form.AppField name="retries">
							{#snippet children(field)}
								<field.TextField
									label="Failures allowed"
									width="medium"
									inputmode="numeric"
									hint="Failed checks in a row before it's unhealthy."
								/>
							{/snippet}
						</form.AppField>
					</SettingsRows>
					<SettingsRows title="Startup">
						<form.AppField name="startPeriodSeconds">
							{#snippet children(field)}
								<field.TextField
									label="Start period"
									width="medium"
									inputmode="numeric"
									placeholder="None"
									endAdornment={seconds}
									hint="Failures during this time after a start don't count."
								/>
							{/snippet}
						</form.AppField>
						<form.AppField name="startIntervalSeconds">
							{#snippet children(field)}
								<field.TextField
									label="Interval while starting"
									width="medium"
									inputmode="numeric"
									placeholder="Same as interval"
									endAdornment={seconds}
									hint="Time between checks until the first one passes. A lower value makes deploys faster."
								/>
							{/snippet}
						</form.AppField>
					</SettingsRows>
				{/if}
			{/snippet}
		</form.Subscribe>
	</FormCard>
</form.AppForm>
