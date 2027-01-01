<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { ServiceBackup } from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	BackupKind,
	createServiceBackupMutationOptions,
	deleteServiceBackupMutationOptions,
	serviceBackupsQueryOptions,
	updateServiceBackupMutationOptions,
} from '#lib/api/backups.ts';
import {
	restoreDatabaseMutationOptions,
	restoreServiceBackupMutationOptions,
} from '#lib/api/restores.ts';
import { ModalSize } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import { backupColumns } from '#lib/features/backups/lib/backup-columns.ts';
import {
	type BackupFormValues,
	backupFormValues,
	recurringBackupBody,
} from '#lib/features/backups/lib/backup-form.ts';
import {
	databaseConnection,
	databaseConnectionBody,
	databaseConnectionChange,
} from '#lib/features/backups/lib/database-connection.ts';
import type { RestoreFormValues } from '#lib/features/backups/lib/restore-form.ts';
import { BackupDestinations } from '#lib/features/backups/state/backup-destinations.svelte.ts';
import { BackupRecords } from '#lib/features/backups/state/backup-records.svelte.ts';
import ServiceRecordsView from '#lib/features/services/components/service-records-view.svelte';
import { ServicePage } from '#lib/features/services/lib/navigation/service-routes.ts';
import type { ServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';
import DatabaseArrowUp from '~icons/keyline-icons/database-arrow-up-two-tone';
import RotateCcw from '~icons/keyline-icons/rotate-ccw-two-tone';
import Upload from '~icons/keyline-icons/upload-two-tone';
import BackupModal from './backup-modal.svelte';
import BackupPanel from './backup-panel.svelte';
import ImportDumpModal from './import-dump-modal.svelte';
import NoDestinationNotice from './no-destination-notice.svelte';
import RestoreModal, { type RestoreSource } from './restore-modal.svelte';

interface DatabaseBackupsViewProps {
	detail: ServiceDetail;
	defaultDatabase: string;
}

const LABEL_SEPARATOR = ' · ';
const WIDE = { size: ModalSize.Lg } as const;

let { detail, defaultDatabase }: DatabaseBackupsViewProps = $props();

const destinations = new BackupDestinations();
const query = createQuery(() => serviceBackupsQueryOptions(detail.serviceId));
const create = createMutation(() =>
	createServiceBackupMutationOptions(detail.serviceId)
);
const update = createMutation(() => updateServiceBackupMutationOptions());
const removal = createMutation(() => deleteServiceBackupMutationOptions());
const records = new BackupRecords<ServiceBackup>({
	kind: BackupKind.Database,
	get detail() {
		return detail;
	},
	removal,
	backups: () => query.data ?? [],
	label: (backup) => backup.customName || backup.databaseName,
});
let restoringId = $state('');
const restoreBackup = createMutation(() =>
	restoreServiceBackupMutationOptions(restoringId)
);
const restoreFile = createMutation(() =>
	restoreDatabaseMutationOptions(detail.serviceId)
);
const composeId = $derived(detail.isCompose ? detail.serviceId : null);

const columns = backupColumns<ServiceBackup>({
	nameHeader: 'Database',
	label: ({ databaseName }) => databaseName,
	sublabel: ({ serviceName, customName }) =>
		[serviceName, customName].filter(Boolean).join(LABEL_SEPARATOR),
	destinationName: ({ destinationId }) => destinations.nameOf(destinationId),
});

function save(
	editing: ServiceBackup | null,
	values: BackupFormValues
): Promise<unknown> {
	const body = {
		...recurringBackupBody(values),
		databaseName: values.source.trim(),
		customName: values.name.trim(),
	};
	return editing
		? update.mutateAsync({
				id: editing.id,
				body: {
					...body,
					...databaseConnectionChange(values.connection, editing),
				},
			})
		: create.mutateAsync({
				...body,
				...databaseConnectionBody(values.connection),
			});
}

function openEditor(backup: ServiceBackup | null): void {
	void modals.open(
		BackupModal,
		{
			kind: BackupKind.Database,
			editing: backup !== null,
			values: backupFormValues({
				backup,
				name: backup?.customName ?? '',
				source: backup?.databaseName ?? defaultDatabase,
				connection: composeId ? databaseConnection(backup) : null,
				turnOff: false,
				destinationId: destinations.items.at(0)?.id ?? '',
			}),
			destinations: destinations.options,
			composeId,
			onSave: (values: BackupFormValues) => save(backup, values),
		},
		WIDE
	);
}

function openRestore(
	backup: ServiceBackup | null,
	source: RestoreSource | null
): void {
	restoringId = backup?.id ?? '';
	void modals.open(
		RestoreModal,
		{
			kind: BackupKind.Database,
			source,
			target: backup?.databaseName ?? defaultDatabase,
			destinations: destinations.options,
			composeId: backup ? null : composeId,
			onRestore: (values: RestoreFormValues) => restore(backup, values),
		},
		WIDE
	);
}

async function restore(
	backup: ServiceBackup | null,
	{
		destinationId,
		file,
		target: databaseName,
		connection,
		replaceExisting,
	}: RestoreFormValues
): Promise<void> {
	const body = { file, databaseName, replaceExisting };
	records.showRun(
		backup
			? await restoreBackup.mutateAsync(body)
			: await restoreFile.mutateAsync({
					...body,
					...databaseConnectionBody(connection),
					destinationId,
				})
	);
}

async function openImport(): Promise<void> {
	const deployment = await modals.open(ImportDumpModal, {
		serviceId: detail.serviceId,
		isCompose: detail.isCompose,
		databaseName: defaultDatabase,
	});
	if (deployment) records.showRun(deployment);
}
</script>

{#snippet notice()}
	{#if destinations.missing}
		<NoDestinationNotice canWrite={destinations.canWrite} />
	{/if}
{/snippet}

<ServiceRecordsView
	page={ServicePage.Backups}
	{query}
	{columns}
	canWrite={records.access.canWrite}
	canDelete={records.access.canDelete}
	onAdd={() => openEditor(null)}
	onEdit={openEditor}
	onDelete={records.confirmDelete}
	recordLabel={(backup) => backup.customName || backup.databaseName}
	addLabel="Add backup"
	addDisabledReason={destinations.blockedReason}
	icon={DatabaseArrowUp}
	emptyTitle="No backups configured"
	emptyDescription="Back up a database to your own S3 bucket on a schedule."
	errorMessage="Couldn't load backups"
	rowActions={records.rowActions}
	openId={records.openId}
	onOpen={records.open}
	{notice}
	moreActions={[
		{
			label: 'Import a dump',
			icon: Upload,
			visible: records.access.canRestore,
			onSelect: () => void openImport(),
		},
		{
			label: 'Restore from a destination',
			icon: RotateCcw,
			visible:
				records.access.canRestoreFromDestination && !destinations.missing,
			onSelect: () => openRestore(null, null),
		},
	]}
/>

{#if records.opened}
	{const backup = $derived(records.opened)}
	{#key backup.id}
		<BackupPanel
			kind={BackupKind.Database}
			{backup}
			title={backup.customName || backup.databaseName}
			destinationName={destinations.nameOf(backup.destinationId)}
			canRestore={records.access.canRestore}
			runHref={records.runHref}
			onRestore={({ key }) =>
				openRestore(backup, {
					destinationId: backup.destinationId,
					file: key,
				})}
			onClose={records.close}
		/>
	{/key}
{/if}
