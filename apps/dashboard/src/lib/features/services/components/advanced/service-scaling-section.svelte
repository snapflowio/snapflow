<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { MAXIMUM_WORKLOAD_STOP_GRACE_SECONDS } from '@snapflow/schemas/workload/constants/workload.constants';
import * as z from 'zod';
import { wholeNumberText } from '#lib/utils/format.ts';

const MINIMUM_REPLICAS = 1;
const scalingFormSchema = z.object({
	replicas: wholeNumberText({ minimum: MINIMUM_REPLICAS }),
	stopGracePeriodSeconds: wholeNumberText({
		optional: true,
		maximum: MAXIMUM_WORKLOAD_STOP_GRACE_SECONDS,
		message: `Enter 0 to ${MAXIMUM_WORKLOAD_STOP_GRACE_SECONDS} seconds`,
	}),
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
	APPLIES_ON_RELOAD_NOTE,
	type ServiceScalingSectionProps,
} from '#lib/features/services/lib/service-settings.ts';
import { toOptionalNumber } from '#lib/utils/format.ts';
import StopGracePeriodField from './stop-grace-period-field.svelte';

let { settings, canWrite, onSave }: ServiceScalingSectionProps = $props();

const form = createAppForm(() => ({
	defaultValues: {
		replicas: String(settings.replicas),
		stopGracePeriodSeconds: settings.stopGracePeriodSeconds?.toString() ?? '',
	},
	validationLogic: revalidateLogic(),
	validators: { onDynamic: scalingFormSchema },
	onSubmit: async ({ value, formApi }) => {
		const saved = await submitMutation(() =>
			onSave({
				replicas: Number(value.replicas),
				stopGracePeriodSeconds:
					toOptionalNumber(value.stopGracePeriodSeconds) ?? null,
			})
		);
		if (saved) formApi.reset(value);
	},
}));
</script>

<form.AppForm>
	<FormCard
		title="Replicas and updates"
		description="How many copies run, and how long an old copy has to finish during an update."
		footerNote={APPLIES_ON_RELOAD_NOTE}
		canSave={canWrite}
		onsubmit={formSubmitHandler(form)}
	>
		<SettingsRows>
			<form.AppField name="replicas">
				{#snippet children(field)}
					<field.TextField
						label="Replicas"
						width="short"
						inputmode="numeric"
						hint="All replicas run on the same machine. A service with volumes runs one."
					/>
				{/snippet}
			</form.AppField>
			<form.AppField name="stopGracePeriodSeconds">
				{#snippet children()}
					<StopGracePeriodField noun="container" />
				{/snippet}
			</form.AppField>
		</SettingsRows>
	</FormCard>
</form.AppForm>
