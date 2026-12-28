<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { composeFileField } from '@snapflow/schemas/compose/fields/compose-source.field';
import * as z from 'zod';

const composeFileFormSchema = z.object({ composeFile: composeFileField });

const PLACEHOLDER =
	'services:\n  web:\n    image: nginx:alpine\n    ports:\n      - "80"\n';
const FILE_HIDDEN =
	"You can't see the Compose file because your role can't read environment variables.";
</script>

<script lang="ts">
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation } from '@tanstack/svelte-query';
import { saveComposeFileMutationOptions } from '#lib/api/compose.ts';
import { CodeEditorLanguage } from '#lib/components/code-editor/code-editor.svelte.ts';
import CodeField from '#lib/components/form/code-field.svelte';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import FormCard from '#lib/components/form/form-card.svelte';
import { formSubmitHandler } from '#lib/components/form/submit.ts';
import SettingsNote from '#lib/components/settings/settings-note.svelte';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import type { ComposeSourceCardProps } from '#lib/features/compose/lib/compose-source.ts';
import { getComposeDetail } from '#lib/features/compose/state/compose-detail.svelte.ts';
import StoredTextConflict from '#lib/features/services/components/stored-text-conflict.svelte';
import { StoredText } from '#lib/features/services/state/stored-text.svelte.ts';

let { compose, canWrite, active, picker, note }: ComposeSourceCardProps =
	$props();

const { query } = getComposeDetail();
const readable = $derived(compose.composeFile !== null);
const editable = $derived(canWrite && readable);
const stored = $derived(compose.composeFile ?? '');

const save = createMutation(() => saveComposeFileMutationOptions(compose.id));
const form = createAppForm(() => ({
	defaultValues: { composeFile: stored },
	validationLogic: revalidateLogic(),
	validators: { onDynamic: composeFileFormSchema },
	onSubmit: async ({ value, formApi }) => {
		const saved = await text.save(
			value.composeFile,
			(composeFile, expectedComposeFile) =>
				save.mutateAsync({ composeFile, expectedComposeFile })
		);
		if (saved) formApi.reset(value);
	},
}));
const draft = form.useSelector((state) => state.values.composeFile);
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
		description="Where the Compose file of this project comes from."
		tabs={picker}
		footerNote={note}
		canSave={editable}
		saveUnchanged={!active}
		onsubmit={formSubmitHandler(form)}
	>
		<SettingsRows>
			{#if text.conflict}
				<SettingsNote>
					<StoredTextConflict {text} />
				</SettingsNote>
			{/if}
			{#if readable}
				<form.AppField name="composeFile">
					{#snippet children()}
						<CodeField
							label="Compose file"
							language={CodeEditorLanguage.Yaml}
							placeholder={PLACEHOLDER}
							readOnly={!editable}
							class="h-[460px]"
						/>
					{/snippet}
				</form.AppField>
			{:else}
				<SettingsNote>
					<Notice announce={false} title={FILE_HIDDEN} />
				</SettingsNote>
			{/if}
		</SettingsRows>
	</FormCard>
</form.AppForm>
