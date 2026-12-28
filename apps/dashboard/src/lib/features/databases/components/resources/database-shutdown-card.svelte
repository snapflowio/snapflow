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
import { MAXIMUM_WORKLOAD_STOP_GRACE_SECONDS } from '@snapflow/schemas/workload/constants/workload.constants';
import * as z from 'zod';
import { wholeNumberText } from '#lib/utils/format.ts';

interface DatabaseShutdownCardProps {
	database: Database;
	canWrite: boolean;
	onSave: (
		change: Pick<UpdateDatabase, 'stopGracePeriodSeconds'>
	) => Promise<unknown>;
}

const shutdownFormSchema = z.object({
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
import StopGracePeriodField from '#lib/features/services/components/advanced/stop-grace-period-field.svelte';
import { APPLIES_ON_RELOAD_NOTE } from '#lib/features/services/lib/service-settings.ts';
import { toOptionalNumber } from '#lib/utils/format.ts';

let { database, canWrite, onSave }: DatabaseShutdownCardProps = $props();

const form = createAppForm(() => ({
	defaultValues: {
		stopGracePeriodSeconds: database.stopGracePeriodSeconds?.toString() ?? '',
	},
	validationLogic: revalidateLogic(),
	validators: { onDynamic: shutdownFormSchema },
	onSubmit: async ({ value, formApi }) => {
		const saved = await submitMutation(() =>
			onSave({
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
		title="Shutdown"
		description="How long the database has to write its data to disk when it stops."
		footerNote={APPLIES_ON_RELOAD_NOTE}
		canSave={canWrite}
		onsubmit={formSubmitHandler(form)}
	>
		<SettingsRows>
			<form.AppField name="stopGracePeriodSeconds">
				{#snippet children()}
					<StopGracePeriodField noun="database" />
				{/snippet}
			</form.AppField>
		</SettingsRows>
	</FormCard>
</form.AppForm>
