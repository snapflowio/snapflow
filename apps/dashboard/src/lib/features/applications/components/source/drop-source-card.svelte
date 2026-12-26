<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { APPLICATION_LIMITS } from '@snapflow/schemas/application/constants/application.constants';
import { buildPathField } from '@snapflow/schemas/application/fields/build-setting.field';
import { formatBytes } from '@snapflow/schemas/common/utils/format-bytes.util';
import * as z from 'zod';

const UploadStage = {
	Preparing: 'Preparing the file',
	Uploading: 'Uploading the file',
	Checking: 'Checking the file',
} as const;

const ZIP_EXTENSION = '.zip';
const SHORT_HASH_LENGTH = 12;
const FILE_HINT = `One ${ZIP_EXTENSION} file of at most ${formatBytes(APPLICATION_LIMITS.DROP_ARCHIVE_BYTES)} with the files of your application.`;

function dropFormSchema(savedHash: string | undefined) {
	return z.object({
		archive: z
			.instanceof(File)
			.nullable()
			.refine((file) => file !== null || savedHash, 'Choose a zip file')
			.refine(
				(file) => !file || file.name.toLowerCase().endsWith(ZIP_EXTENSION),
				'Choose a zip file'
			)
			.refine((file) => file?.size !== 0, 'The file is empty')
			.refine(
				(file) => !file || file.size <= APPLICATION_LIMITS.DROP_ARCHIVE_BYTES,
				`The file can be at most ${formatBytes(APPLICATION_LIMITS.DROP_ARCHIVE_BYTES)}`
			),
		buildPath: buildPathField,
	});
}
</script>

<script lang="ts">
import { APPLICATION_DEFAULTS } from '@snapflow/schemas/application/constants/application.constants';
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation } from '@tanstack/svelte-query';
import { watch } from 'runed';
import { saveDropSourceMutationOptions } from '#lib/api/applications.ts';
import { inlineFailureMutation } from '#lib/api/client/mutation-meta.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import FileDropField from '#lib/components/form/file-drop-field.svelte';
import FormCard from '#lib/components/form/form-card.svelte';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import SettingsNote from '#lib/components/settings/settings-note.svelte';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import { announcer } from '#lib/components/ui/announcer/announcer.svelte.ts';
import Notice from '#lib/components/ui/notice.svelte';
import type { SourceCardProps } from '#lib/features/applications/lib/application-source.ts';
import { PERCENT_SCALE } from '#lib/utils/format.ts';

let { application, canWrite, active, picker, note }: SourceCardProps = $props();

let progress = $state(0);
const save = createMutation(() =>
	inlineFailureMutation(saveDropSourceMutationOptions(application.id))
);
const savedHash = $derived(application.drop?.hash);
const uploading = $derived(
	save.isPending && save.variables.archive instanceof File
);
const stage = $derived.by(() => {
	if (progress === 0) return UploadStage.Preparing;
	return progress < 1 ? UploadStage.Uploading : UploadStage.Checking;
});
const status = $derived(
	stage === UploadStage.Uploading
		? `Uploading ${Math.floor(progress * PERCENT_SCALE)}%`
		: stage
);

watch(
	() => (uploading ? stage : null),
	(current) => {
		if (current) announcer.announce(current);
	}
);

const form = createAppForm(() => ({
	defaultValues: {
		archive: null as File | null,
		buildPath: application.drop?.buildPath ?? APPLICATION_DEFAULTS.BUILD_PATH,
	},
	validationLogic: revalidateLogic(),
	validators: { onDynamic: dropFormSchema(savedHash) },
	onSubmit: async ({ value, formApi }) => {
		const archive = value.archive ?? savedHash;
		if (!archive) return;
		progress = 0;
		const saved = await submitMutation(() =>
			save.mutateAsync({
				archive,
				buildPath: value.buildPath || APPLICATION_DEFAULTS.BUILD_PATH,
				onProgress: (fraction) => {
					progress = fraction;
				},
			})
		);
		if (saved) formApi.reset({ ...value, archive: null });
	},
}));
</script>

{#snippet footerNote()}
	{#if uploading}
		<span class="tabular-nums">{status}</span>
	{:else}
		{note}
	{/if}
{/snippet}

<form.AppForm>
	<FormCard
		title="Source"
		description="Where the code or image of this service comes from."
		tabs={picker}
		{footerNote}
		canSave={canWrite}
		saveUnchanged={!active}
		onsubmit={formSubmitHandler(form)}
	>
		<SettingsRows>
			{#if save.error}
				<SettingsNote>
					<Notice
						tone="error"
						title="The zip file wasn't saved."
						description={save.error.message}
					/>
				</SettingsNote>
			{/if}
			<form.AppField name="archive">
				{#snippet children()}
					<FileDropField
						label="Zip file"
						accept={ZIP_EXTENSION}
						prompt={savedHash
							? 'Drop a zip file here to replace the saved one'
							: 'Drop a zip file here'}
						hint={savedHash
							? `${FILE_HINT} Saved file: SHA-256 ${savedHash.slice(0, SHORT_HASH_LENGTH)}.`
							: FILE_HINT}
						disabled={!canWrite || save.isPending}
					/>
				{/snippet}
			</form.AppField>
			<form.AppField name="buildPath">
				{#snippet children(field)}
					<field.TextField
						label="Build path"
						monospace
						autocomplete="off"
						placeholder={APPLICATION_DEFAULTS.BUILD_PATH}
						hint="The directory of the application inside the zip file."
					/>
				{/snippet}
			</form.AppField>
		</SettingsRows>
	</FormCard>
</form.AppForm>
