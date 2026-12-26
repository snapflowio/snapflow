<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import ArchiveRestore from '@lucide/svelte/icons/archive-restore';
import HardDriveUpload from '@lucide/svelte/icons/hard-drive-upload';
import { ServiceKind, type VolumeArchive } from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	BackupKind,
	createVolumeArchiveMutationOptions,
	deleteVolumeArchiveMutationOptions,
	updateVolumeArchiveMutationOptions,
	volumeArchivesQueryOptions,
} from '#lib/api/backups.ts';
import {
	restoreServiceVolumeMutationOptions,
	restoreVolumeArchiveMutationOptions,
} from '#lib/api/restores.ts';
import { serviceVolumesQueryOptions } from '#lib/api/services/mounts.ts';
import { ModalSize } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import { backupColumns } from '#lib/features/backups/lib/backup-columns.ts';
import { DATABASE_VOLUME_RESTORE_WARNING } from '#lib/features/backups/lib/backup-copy.ts';
import {
	type BackupFormValues,
	backupFormValues,
	recurringBackupBody,
} from '#lib/features/backups/lib/backup-form.ts';
import type { RestoreFormValues } from '#lib/features/backups/lib/restore-form.ts';
import { BackupDestinations } from '#lib/features/backups/state/backup-destinations.svelte.ts';
import { BackupRecords } from '#lib/features/backups/state/backup-records.svelte.ts';
import ServiceRecordsView from '#lib/features/services/components/service-records-view.svelte';
import { ServicePage } from '#lib/features/services/lib/navigation/service-routes.ts';
import type { ServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';
import BackupModal from './backup-modal.svelte';
import BackupPanel from './backup-panel.svelte';
import NoDestinationNotice from './no-destination-notice.svelte';
import RestoreModal, { type RestoreSource } from './restore-modal.svelte';

const WIDE = { size: ModalSize.Lg } as const;

let { detail }: { detail: ServiceDetail } = $props();

const destinations = new BackupDestinations();
const query = createQuery(() => volumeArchivesQueryOptions(detail.serviceId));
const volumesQuery = createQuery(() =>
	serviceVolumesQueryOptions(detail.serviceId)
);
const create = createMutation(() =>
	createVolumeArchiveMutationOptions(detail.serviceId)
);
const update = createMutation(() => updateVolumeArchiveMutationOptions());
const removal = createMutation(() => deleteVolumeArchiveMutationOptions());
const records = new BackupRecords<VolumeArchive>({
	kind: BackupKind.Volume,
	get detail() {
		return detail;
	},
	removal,
	backups: () => query.data ?? [],
	label: ({ name }) => name,
});
let restoringId = $state('');
const restoreBackup = createMutation(() =>
	restoreVolumeArchiveMutationOptions(restoringId)
);
const restoreFile = createMutation(() =>
	restoreServiceVolumeMutationOptions(detail.serviceId)
);
const isDatabase = $derived(detail.service.kind === ServiceKind.Database);
const volumes = $derived(
	(volumesQuery.data ?? []).map(({ name }) => ({ value: name, label: name }))
);
const defaultVolume = $derived(volumes.at(0)?.value ?? '');

const columns = backupColumns<VolumeArchive>({
	nameHeader: 'Name',
	label: ({ name }) => name,
	sublabel: ({ volumeName }) => volumeName,
	destinationName: ({ destinationId }) => destinations.nameOf(destinationId),
});

function save(
	editing: VolumeArchive | null,
	values: BackupFormValues
): Promise<unknown> {
	const body = {
		...recurringBackupBody(values),
		name: values.name.trim(),
		volumeName: values.source,
		turnOff: values.turnOff,
	};
	return editing
		? update.mutateAsync({ id: editing.id, body })
		: create.mutateAsync(body);
}

function openEditor(backup: VolumeArchive | null): void {
	void modals.open(
		BackupModal,
		{
			kind: BackupKind.Volume,
			editing: backup !== null,
			values: backupFormValues({
				backup,
				name: backup?.name ?? '',
				source: backup?.volumeName ?? defaultVolume,
				turnOff: backup?.turnOff ?? isDatabase,
				destinationId: destinations.items.at(0)?.id ?? '',
			}),
			destinations: destinations.options,
			volumes,
			turnOffRequired: isDatabase,
			onSave: (values: BackupFormValues) => save(backup, values),
		},
		WIDE
	);
}

function openRestore(
	backup: VolumeArchive | null,
	source: RestoreSource | null
): void {
	restoringId = backup?.id ?? '';
	void modals.open(
		RestoreModal,
		{
			kind: BackupKind.Volume,
			source,
			target: backup?.volumeName ?? defaultVolume,
			destinations: destinations.options,
			volumes,
			warning: isDatabase ? DATABASE_VOLUME_RESTORE_WARNING : undefined,
			onRestore: (values: RestoreFormValues) => restore(backup, values),
		},
		WIDE
	);
}

async function restore(
	backup: VolumeArchive | null,
	{ destinationId, file, target: volumeName }: RestoreFormValues
): Promise<void> {
	records.showRun(
		backup
			? await restoreBackup.mutateAsync({ file, volumeName })
			: await restoreFile.mutateAsync({ destinationId, file, volumeName })
	);
}
</script>

{#snippet notice()}
	{#if destinations.missing}
		<NoDestinationNotice canWrite={destinations.canWrite} />
	{/if}
{/snippet}

<ServiceRecordsView
	page={ServicePage.VolumeBackups}
	{query}
	{columns}
	canWrite={records.access.canWrite}
	canDelete={records.access.canDelete}
	onAdd={() => openEditor(null)}
	onEdit={openEditor}
	onDelete={records.confirmDelete}
	recordLabel={({ name }) => name}
	addLabel="Add backup"
	addDisabledReason={destinations.blockedReason}
	icon={HardDriveUpload}
	emptyTitle="No volume backups configured"
	emptyDescription="Copy the files of a volume to your own S3 bucket on a schedule."
	errorMessage="Couldn't load volume backups"
	rowActions={records.rowActions}
	openId={records.openId}
	onOpen={records.open}
	{notice}
	moreActions={[
		{
			label: 'Restore from a destination',
			icon: ArchiveRestore,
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
			kind={BackupKind.Volume}
			{backup}
			title={backup.name}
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
