<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ChipOption } from '#lib/components/ui/chip/chip-selection.ts';
import type { RestoreFormValues } from '#lib/features/backups/lib/restore-form.ts';

export interface RestoreSource {
	destinationId: string;
	file: string;
}

interface RestoreModalProps {
	kind: BackupKind;
	source: RestoreSource | null;
	target: string;
	destinations: readonly ChipOption[];
	volumes?: readonly ChipOption[];
	composeId?: string | null;
	warning?: string;
	onRestore: (values: RestoreFormValues) => Promise<unknown>;
}

const DESCRIPTION: Readonly<Record<BackupKind, string>> = {
	[BackupKind.Database]: 'Loads a backup file into a database on this server.',
	[BackupKind.Volume]:
		'Replaces every file of the volume with the files of the backup. The service is offline during the restore.',
};
</script>

<script lang="ts">
import { revalidateLogic } from '@tanstack/svelte-form';
import { BackupKind } from '#lib/api/backups.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import { replaceExistingDescription } from '#lib/features/backups/lib/backup-copy.ts';
import { databaseConnection } from '#lib/features/backups/lib/database-connection.ts';
import { restoreFormSchema } from '#lib/features/backups/lib/restore-form.ts';
import DatabaseConnectionField from './database-connection-field.svelte';
import DestinationFilePicker from './destination-file-picker.svelte';

let {
	kind,
	source,
	target,
	destinations,
	volumes = [],
	composeId = null,
	warning,
	onRestore,
}: RestoreModalProps = $props();

const modal = useModal();

const form = createAppForm(() => ({
	defaultValues: {
		destinationId: source?.destinationId ?? '',
		file: source?.file ?? '',
		target,
		connection: composeId ? databaseConnection(null) : null,
		replaceExisting: false,
	},
	validationLogic: revalidateLogic(),
	validators: { onDynamic: restoreFormSchema(kind) },
	onSubmit: async ({ value }) => {
		if (await submitMutation(() => onRestore(value))) modal.settle();
	},
}));
const destinationId = form.useSelector((state) => state.values.destinationId);
const pristine = form.useSelector((state) => state.isDefaultValue);
const submitting = form.useSelector((state) => state.isSubmitting);

modal.guard({
	pending: () => submitting.current,
	dirty: () => !pristine.current,
});
</script>

<ModalHeader>Restore backup</ModalHeader>
<form class="contents" onsubmit={formSubmitHandler(form)}>
	<form.AppForm>
		<ModalBody>
			<p class="text-pretty text-(--text-muted) text-sm">{DESCRIPTION[kind]}</p>
			{#if source}
				<div class="flex min-w-0 flex-col gap-1">
					<span class="font-medium text-(--text-primary) text-sm">File</span>
					<span class="break-all font-mono text-(--text-muted) text-xs">
						{source.file}
					</span>
				</div>
			{:else}
				<form.AppField
					name="destinationId"
					listeners={{ onChange: () => form.setFieldValue('file', '') }}
				>
					{#snippet children(field)}
						<field.SelectField
							label="Destination"
							placeholder="Choose a destination"
							options={destinations}
						/>
					{/snippet}
				</form.AppField>
				{#if destinationId.current}
					<form.AppField name="file">
						{#snippet children()}
							<DestinationFilePicker destinationId={destinationId.current} />
						{/snippet}
					</form.AppField>
				{/if}
			{/if}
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
					{#if kind === BackupKind.Database}
						<field.TextField
							label="Restore into database"
							monospace
							hint="Created when it doesn't exist."
						/>
					{:else}
						<field.SelectField
							label="Restore into volume"
							placeholder="Choose a volume"
							options={volumes}
						/>
					{/if}
				{/snippet}
			</form.AppField>
			{#if kind === BackupKind.Database}
				<form.AppField name="replaceExisting">
					{#snippet children(field)}
						<field.SwitchField
							label="Replace existing data"
							description={replaceExistingDescription('restore')}
						/>
					{/snippet}
				</form.AppField>
			{/if}
			{#if warning}
				<Notice
					tone="warning"
					announce={false}
					title="The passwords are restored too."
					description={warning}
				/>
			{/if}
		</ModalBody>
		<ModalFooter>
			{#snippet primary()}
				<form.SubmitButton>Restore backup</form.SubmitButton>
			{/snippet}
		</ModalFooter>
	</form.AppForm>
</form>
