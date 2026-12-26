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

interface DatabaseImageCardProps {
	database: Database;
	canWrite: boolean;
	onSave: (change: Pick<UpdateDatabase, 'image'>) => Promise<unknown>;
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
import SettingsNote from '#lib/components/settings/settings-note.svelte';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import {
	databaseImageFormSchema,
	engineProfile,
} from '#lib/features/databases/lib/database-forms.ts';
import { ENGINE_GUIDE } from '#lib/features/databases/lib/engine-guide.ts';
import { APPLIES_ON_DEPLOY_NOTE } from '#lib/features/services/lib/service-settings.ts';

let { database, canWrite, onSave }: DatabaseImageCardProps = $props();

const form = createAppForm(() => ({
	defaultValues: { image: database.image },
	validationLogic: revalidateLogic(),
	validators: { onDynamic: databaseImageFormSchema },
	onSubmit: async ({ value, formApi }) => {
		const image = value.image.trim();
		if (await submitMutation(() => onSave({ image }))) formApi.reset({ image });
	},
}));
</script>

<form.AppForm>
	<FormCard
		title="Image and version"
		description={database.dataVersion
			? `The data was last used by version ${database.dataVersion}.`
			: 'The image this database runs. Its tag sets the version.'}
		footerNote={APPLIES_ON_DEPLOY_NOTE}
		canSave={canWrite}
		onsubmit={formSubmitHandler(form)}
	>
		<SettingsRows>
			<form.AppField name="image">
				{#snippet children(field)}
					<field.TextField
						label="Image"
						monospace
						autocomplete="off"
						placeholder={engineProfile(database.engine).image}
					/>
				{/snippet}
			</form.AppField>
			{#if database.dataVolumeId}
				<SettingsNote>
					<Notice
						tone="warning"
						announce={false}
						title="Check the version before you change it."
						description={ENGINE_GUIDE[database.engine].versionRule}
					/>
				</SettingsNote>
			{/if}
		</SettingsRows>
	</FormCard>
</form.AppForm>
