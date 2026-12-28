<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Database, UpdateDatabase } from '@snapflow/api-client';
import { startCommandField } from '@snapflow/schemas/service/fields/start-command.field';
import * as z from 'zod';

interface DatabaseArgumentsCardProps {
	database: Database;
	canWrite: boolean;
	onSave: (change: Pick<UpdateDatabase, 'args'>) => Promise<unknown>;
}

const argumentsFormSchema = z.object({ args: startCommandField });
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
import { ENGINE_GUIDE } from '#lib/features/databases/lib/engine-guide.ts';
import {
	ARGUMENT_ROWS,
	ARGUMENTS_HINT,
	formatArguments,
	parseArguments,
} from '#lib/features/services/lib/forms/container-arguments.ts';
import { APPLIES_ON_RELOAD_NOTE } from '#lib/features/services/lib/service-settings.ts';

let { database, canWrite, onSave }: DatabaseArgumentsCardProps = $props();

const form = createAppForm(() => ({
	defaultValues: { args: formatArguments(database.args) },
	validationLogic: revalidateLogic(),
	validators: { onDynamic: argumentsFormSchema },
	onSubmit: async ({ value, formApi }) => {
		const saved = await submitMutation(() =>
			onSave({ args: parseArguments(value.args) })
		);
		if (saved) formApi.reset(value);
	},
}));
</script>

<form.AppForm>
	<FormCard
		title="Start arguments"
		description="Options passed to the database server when it starts."
		footerNote={APPLIES_ON_RELOAD_NOTE}
		canSave={canWrite}
		onsubmit={formSubmitHandler(form)}
	>
		<SettingsRows>
			<form.AppField name="args">
				{#snippet children(field)}
					<field.TextareaField
						label="Arguments (optional)"
						monospace
						rows={ARGUMENT_ROWS}
						placeholder={ENGINE_GUIDE[database.engine].argumentsPlaceholder}
						hint={ARGUMENTS_HINT}
					/>
				{/snippet}
			</form.AppField>
		</SettingsRows>
	</FormCard>
</form.AppForm>
