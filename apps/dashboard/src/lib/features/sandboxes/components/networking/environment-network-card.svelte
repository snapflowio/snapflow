<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Sandbox } from '@snapflow/api-client';
import * as z from 'zod';

const networkSchema = z.object({ joinEnvironmentNetwork: z.boolean() });

interface EnvironmentNetworkCardProps {
	sandbox: Sandbox;
	canWrite: boolean;
}
</script>

<script lang="ts">
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation } from '@tanstack/svelte-query';
import { setSandboxEnvironmentMutationOptions } from '#lib/api/sandboxes/sandbox-lifecycle.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import FormCard from '#lib/components/form/form-card.svelte';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import {
	JOIN_NETWORK_DESCRIPTION,
	JOIN_NETWORK_LABEL,
} from '#lib/features/sandboxes/lib/sandbox-environment.ts';

let { sandbox, canWrite }: EnvironmentNetworkCardProps = $props();

const change = createMutation(() => setSandboxEnvironmentMutationOptions());
const form = createAppForm(() => ({
	defaultValues: { joinEnvironmentNetwork: sandbox.joinEnvironmentNetwork },
	validationLogic: revalidateLogic(),
	validators: { onDynamic: networkSchema },
	onSubmit: async ({ value, formApi }) => {
		const changed = await submitMutation(() =>
			change.mutateAsync({
				sandboxId: sandbox.id,
				body: { environmentId: sandbox.environmentId, ...value },
			})
		);
		if (changed) formApi.reset(value);
	},
}));
</script>

<form.AppForm>
	<FormCard
		title="Membership"
		description="Joining or leaving does not restart the sandbox."
		canSave={canWrite}
		onsubmit={formSubmitHandler(form)}
	>
		<SettingsRows>
			<form.AppField name="joinEnvironmentNetwork">
				{#snippet children(field)}
					<field.SwitchField
						label={JOIN_NETWORK_LABEL}
						description={JOIN_NETWORK_DESCRIPTION}
					/>
				{/snippet}
			</form.AppField>
		</SettingsRows>
	</FormCard>
</form.AppForm>
