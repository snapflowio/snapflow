<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import * as z from 'zod';

interface RollbackSettingsCardProps {
	rollbackActive: boolean;
	canWrite: boolean;
	onSave: (change: { rollbackActive: boolean }) => Promise<unknown>;
}

const STORAGE_WARNING =
	'Kept versions count as stored data. The running version is free.';
const rollbackSettingsSchema = z.object({ rollbackActive: z.boolean() });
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

let { rollbackActive, canWrite, onSave }: RollbackSettingsCardProps = $props();

const form = createAppForm(() => ({
	defaultValues: { rollbackActive },
	validationLogic: revalidateLogic(),
	validators: { onDynamic: rollbackSettingsSchema },
	onSubmit: async ({ value, formApi }) => {
		if (await submitMutation(() => onSave(value))) formApi.reset(value);
	},
}));
</script>

<form.AppForm>
	<FormCard
		title="Rollback settings"
		description="Choose whether earlier versions are kept."
		footerNote={STORAGE_WARNING}
		canSave={canWrite}
		onsubmit={formSubmitHandler(form)}
	>
		<SettingsRows>
			<form.AppField name="rollbackActive">
				{#snippet children(field)}
					<field.SwitchField
						label="Enable rollbacks"
						description="Allow rolling back to previous deployments."
					/>
				{/snippet}
			</form.AppField>
		</SettingsRows>
	</FormCard>
</form.AppForm>
