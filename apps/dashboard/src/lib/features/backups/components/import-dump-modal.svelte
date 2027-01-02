<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ModalResult } from '#lib/components/ui/modal/modal-entry.svelte.ts';

interface ImportDumpModalProps extends ModalResult<Deployment> {
	serviceId: string;
	isCompose: boolean;
	databaseName: string;
}

const FILE_REQUIRED_MESSAGE = 'Choose a dump file';
const FILE_SIZE_MESSAGE = `The file can be at most ${formatBytes(DATABASE_IMPORT_MAXIMUM_BYTES)}`;

const importFormSchema = z.object({
	file: z
		.instanceof(File, { error: FILE_REQUIRED_MESSAGE })
		.nullable()
		.refine((file) => file !== null && file.size > 0, FILE_REQUIRED_MESSAGE)
		.refine(
			(file) => file === null || file.size <= DATABASE_IMPORT_MAXIMUM_BYTES,
			FILE_SIZE_MESSAGE
		),
	target: backupDatabaseNameField,
	connection: databaseConnectionField,
	replaceExisting: z.boolean(),
});
</script>

<script lang="ts">
import type { Deployment } from '@snapflow/api-client';
import { DATABASE_IMPORT_MAXIMUM_BYTES } from '@snapflow/schemas/backup/constants/backup.constants';
import { backupDatabaseNameField } from '@snapflow/schemas/backup/schemas/backup-fields.schema';
import { formatBytes } from '@snapflow/schemas/common/utils/format-bytes.util';
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation } from '@tanstack/svelte-query';
import { onDestroy } from 'svelte';
import * as z from 'zod';
import { importDatabaseMutationOptions } from '#lib/api/restores.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import FieldError from '#lib/components/form/field-error.svelte';
import { formSubmitHandler } from '#lib/components/form/submit.ts';
import { announcer } from '#lib/components/ui/announcer/announcer.svelte.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import Label from '#lib/components/ui/label.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { replaceExistingDescription } from '#lib/features/backups/lib/backup-copy.ts';
import {
	databaseConnection,
	databaseConnectionBody,
	databaseConnectionField,
} from '#lib/features/backups/lib/database-connection.ts';
import { PERCENT_SCALE } from '#lib/utils/format.ts';
import Upload from '~icons/keyline-icons/upload-two-tone';
import DatabaseConnectionField from './database-connection-field.svelte';

let { serviceId, isCompose, databaseName }: ImportDumpModalProps = $props();

const modal = useModal<Deployment>();

const composeId = $derived(isCompose ? serviceId : null);
const fileInputId = $props.id();
const fileErrorId = `${fileInputId}-error`;
const fileLabelId = `${fileInputId}-label`;
const fileButtonId = `${fileInputId}-button`;
const fileNameId = `${fileInputId}-name`;
let fileInput = $state<HTMLInputElement | null>(null);
let progress = $state<number | null>(null);
const uploading = $derived(progress !== null && progress < 1);
const upload = new AbortController();
onDestroy(() => upload.abort());
const importDump = createMutation(() =>
	importDatabaseMutationOptions(serviceId)
);

const form = createAppForm(() => ({
	defaultValues: {
		file: null as File | null,
		target: databaseName,
		connection: isCompose ? databaseConnection(null) : null,
		replaceExisting: false,
	},
	validationLogic: revalidateLogic(),
	validators: { onDynamic: importFormSchema },
	onSubmit: async ({
		value: { file, target, connection, replaceExisting },
	}) => {
		if (!file) return;
		progress = 0;
		announcer.announce(`Uploading ${file.name}`);
		const deployment = await importDump
			.mutateAsync({
				file,
				...databaseConnectionBody(connection),
				databaseName: target,
				replaceExisting,
				onProgress: (fraction) => {
					progress = fraction;
				},
				signal: upload.signal,
			})
			.catch(() => null);
		progress = null;
		if (deployment) modal.settle(deployment);
	},
}));
const pristine = form.useSelector((state) => state.isDefaultValue);
const submitting = form.useSelector((state) => state.isSubmitting);

modal.guard({
	pending: () => submitting.current && !uploading,
	dirty: () => !pristine.current,
});
</script>

{#snippet uploadStatus()}
	{#if progress !== null}
		<span class="text-(--text-muted) text-sm tabular-nums">
			Uploading {Math.floor(progress * PERCENT_SCALE)}%
		</span>
	{/if}
{/snippet}

<ModalHeader>Import a dump</ModalHeader>
<form class="contents" onsubmit={formSubmitHandler(form)}>
	<form.AppForm>
		<ModalBody>
			<p class="text-pretty text-(--text-muted) text-sm">
				Uploads a dump file from your computer and loads it into this server.
			</p>
			<form.AppField name="file">
				{#snippet children(field)}
					<div class="flex flex-col gap-2">
						<Label id={fileLabelId} for={fileInputId}>Dump file</Label>
						<div class="flex min-w-0 items-center gap-3">
							<Chip
								id={fileButtonId}
								aria-labelledby={`${fileButtonId} ${fileLabelId}`}
								aria-describedby={`${fileNameId} ${fileErrorId}`}
								variant="secondary"
								leftIcon={Upload}
								onclick={() => fileInput?.click()}
							>
								Choose file
							</Chip>
							<span
								id={fileNameId}
								class="min-w-0 truncate text-(--text-muted) text-sm"
							>
								{field.state.value
									? `${field.state.value.name} (${formatBytes(field.state.value.size)})`
									: 'No file chosen'}
							</span>
						</div>
						<input
							bind:this={fileInput}
							id={fileInputId}
							type="file"
							class="sr-only"
							tabindex={-1}
							aria-describedby={fileErrorId}
							onchange={({ currentTarget }) =>
								field.handleChange(currentTarget.files?.item(0) ?? null)}
						>
						<FieldError id={fileErrorId} errors={field.state.meta.errors} />
					</div>
				{/snippet}
			</form.AppField>
			{#if composeId}
				<form.AppField name="connection">
					{#snippet children()}
						<DatabaseConnectionField
							{composeId}
							onDatabaseChange={(name) => form.setFieldValue('target', name)}
						/>
					{/snippet}
				</form.AppField>
			{/if}
			<form.AppField name="target">
				{#snippet children(field)}
					<field.TextField
						label="Import into database"
						monospace
						hint="Created when it doesn't exist."
					/>
				{/snippet}
			</form.AppField>
			<form.AppField name="replaceExisting">
				{#snippet children(field)}
					<field.SwitchField
						label="Replace existing data"
						description={replaceExistingDescription('import')}
					/>
				{/snippet}
			</form.AppField>
		</ModalBody>
		<ModalFooter leading={progress === null ? undefined : uploadStatus}>
			{#snippet primary()}
				<form.SubmitButton>Import dump</form.SubmitButton>
			{/snippet}
		</ModalFooter>
	</form.AppForm>
</form>
