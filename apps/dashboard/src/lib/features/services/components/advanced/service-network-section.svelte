<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Service } from '@snapflow/api-client';
import * as z from 'zod';
import type { SaveServiceSettings } from '#lib/features/services/lib/service-settings.ts';

const networkFormSchema = z.object({ joinEnvironmentNetwork: z.boolean() });

interface ServiceNetworkSectionProps {
	service: Service;
	canWrite: boolean;
	onSave: SaveServiceSettings;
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
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import { APPLIES_NOW_NOTE } from '#lib/features/services/lib/service-settings.ts';

let { service, canWrite, onSave }: ServiceNetworkSectionProps = $props();

const form = createAppForm(() => ({
	defaultValues: {
		joinEnvironmentNetwork: !service.detachFromEnvironmentNetwork,
	},
	validationLogic: revalidateLogic(),
	validators: { onDynamic: networkFormSchema },
	onSubmit: async ({ value, formApi }) => {
		const saved = await submitMutation(() =>
			onSave({ detachFromEnvironmentNetwork: !value.joinEnvironmentNetwork })
		);
		if (saved) formApi.reset(value);
	},
}));
</script>

<form.AppForm>
	<FormCard
		title="Environment network"
		description="The private network between the services of this environment."
		footerNote={APPLIES_NOW_NOTE}
		canSave={canWrite}
		onsubmit={formSubmitHandler(form)}
	>
		<SettingsRows>
			<form.AppField name="joinEnvironmentNetwork">
				{#snippet children(field)}
					<field.SwitchField
						label="Join the environment network"
						description={`Other services reach this one at ${service.appName}, and it can reach them.`}
					/>
				{/snippet}
			</form.AppField>
		</SettingsRows>
	</FormCard>
</form.AppForm>
