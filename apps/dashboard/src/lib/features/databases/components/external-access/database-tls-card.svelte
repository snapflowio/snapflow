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
import * as z from 'zod';

interface DatabaseTlsCardProps {
	database: Database;
	canWrite: boolean;
	onSave: (change: Pick<UpdateDatabase, 'tlsEnabled'>) => Promise<unknown>;
}

const tlsFormSchema = z.object({ tlsEnabled: z.boolean() });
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
import { CERTIFICATE_VERIFICATION_ADVICE } from '#lib/features/databases/lib/database-tls.ts';
import { APPLIES_ON_DEPLOY_NOTE } from '#lib/features/services/lib/service-settings.ts';

let { database, canWrite, onSave }: DatabaseTlsCardProps = $props();

const form = createAppForm(() => ({
	defaultValues: { tlsEnabled: database.tlsEnabled },
	validationLogic: revalidateLogic(),
	validators: { onDynamic: tlsFormSchema },
	onSubmit: async ({ value, formApi }) => {
		if (await submitMutation(() => onSave(value))) formApi.reset(value);
	},
}));
</script>

<form.AppForm>
	<FormCard
		title="TLS"
		description="Encrypt connections with a certificate from your organization's database certificate authority."
		footerNote={APPLIES_ON_DEPLOY_NOTE}
		canSave={canWrite}
		onsubmit={formSubmitHandler(form)}
	>
		<SettingsRows>
			<form.AppField name="tlsEnabled">
				{#snippet children(field)}
					<field.SwitchField
						label="Serve TLS"
						description={`The external URL then requires TLS. ${CERTIFICATE_VERIFICATION_ADVICE}`}
					/>
				{/snippet}
			</form.AppField>
		</SettingsRows>
	</FormCard>
</form.AppForm>
