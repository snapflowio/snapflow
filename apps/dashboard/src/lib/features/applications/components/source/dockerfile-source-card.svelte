<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { dockerfileContentField } from '@snapflow/schemas/application/fields/application-source.field';
import * as z from 'zod';

const dockerfileFormSchema = z.object({
	dockerfileContent: dockerfileContentField,
});

const PLACEHOLDER = 'FROM nginx:alpine';
</script>

<script lang="ts">
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation } from '@tanstack/svelte-query';
import { saveDockerfileSourceMutationOptions } from '#lib/api/applications.ts';
import { CodeEditorLanguage } from '#lib/components/code-editor/code-editor.svelte.ts';
import CodeField from '#lib/components/form/code-field.svelte';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import FormCard from '#lib/components/form/form-card.svelte';
import { formSubmitHandler } from '#lib/components/form/submit.ts';
import SettingsNote from '#lib/components/settings/settings-note.svelte';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import type { SourceCardProps } from '#lib/features/applications/lib/application-source.ts';
import { getApplicationDetail } from '#lib/features/applications/state/application-detail.svelte.ts';
import StoredTextConflict from '#lib/features/services/components/stored-text-conflict.svelte';
import { StoredText } from '#lib/features/services/state/stored-text.svelte.ts';

let { application, canWrite, active, picker, note }: SourceCardProps = $props();

const { query } = getApplicationDetail();
const stored = $derived(application.dockerfileContent ?? '');
const save = createMutation(() =>
	saveDockerfileSourceMutationOptions(application.id)
);
const form = createAppForm(() => ({
	defaultValues: { dockerfileContent: stored },
	validationLogic: revalidateLogic(),
	validators: { onDynamic: dockerfileFormSchema },
	onSubmit: async ({ value, formApi }) => {
		const saved = await text.save(
			value.dockerfileContent,
			(dockerfileContent, expectedDockerfileContent) =>
				save.mutateAsync({ dockerfileContent, expectedDockerfileContent })
		);
		if (saved) formApi.reset(value);
	},
}));
const draft = form.useSelector((state) => state.values.dockerfileContent);
const text = new StoredText({
	query,
	stored: () => stored,
	draft: () => draft.current,
	reset: () => form.reset(),
});
</script>

<form.AppForm>
	<FormCard
		title="Source"
		description="Where the code or image of this service comes from."
		tabs={picker}
		footerNote={note}
		canSave={canWrite}
		saveUnchanged={!active}
		onsubmit={formSubmitHandler(form)}
	>
		<SettingsRows>
			{#if text.conflict}
				<SettingsNote>
					<StoredTextConflict {text} />
				</SettingsNote>
			{/if}
			<form.AppField name="dockerfileContent">
				{#snippet children()}
					<CodeField
						label="Dockerfile"
						language={CodeEditorLanguage.Dockerfile}
						placeholder={PLACEHOLDER}
						readOnly={!canWrite}
						class="h-80"
					/>
				{/snippet}
			</form.AppField>
		</SettingsRows>
	</FormCard>
</form.AppForm>
