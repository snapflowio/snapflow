/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type CreateServiceBackup,
	type CreateVolumeArchive,
	createServiceBackup,
	createVolumeArchive,
	deleteServiceBackup,
	deleteVolumeArchive,
	getServiceBackupDownloadUrl,
	getVolumeArchiveDownloadUrl,
	listOrganizationBackups,
	listOrganizationVolumeArchives,
	listServiceBackupFiles,
	listServiceBackupRuns,
	listVolumeArchiveFiles,
	listVolumeArchiveRuns,
	runServiceBackup,
	runVolumeArchive,
	type ServiceBackup,
	type ServiceBackupListItem,
	type UpdateServiceBackup,
	type UpdateVolumeArchive,
	updateServiceBackup,
	updateVolumeArchive,
	type VolumeArchive,
	type VolumeArchiveListItem,
} from '@snapflow/api-client';
import {
	listOrganizationBackupsQueryKey,
	listOrganizationVolumeArchivesQueryKey,
	listServiceBackupFilesQueryKey,
	listServiceBackupRunsQueryKey,
	listServiceBackupsOptions,
	listServiceBackupsQueryKey,
	listVolumeArchiveFilesQueryKey,
	listVolumeArchiveRunsQueryKey,
	listVolumeArchivesOptions,
	listVolumeArchivesQueryKey,
} from '@snapflow/api-client/svelte-query';
import {
	mutationOptions,
	type QueryKey,
	queryOptions,
} from '@tanstack/svelte-query';
import { allPagesOptions } from '#lib/api/client/cursor-pagination.ts';
import { operationQueryKey } from '#lib/api/client/operation-key.ts';

export const BackupKind = {
	Database: 'database',
	Volume: 'volume',
} as const;

export type BackupKind = (typeof BackupKind)[keyof typeof BackupKind];

export type RecurringBackup = ServiceBackup | VolumeArchive;

export type ListedBackup =
	| (ServiceBackupListItem & { kind: typeof BackupKind.Database })
	| (VolumeArchiveListItem & { kind: typeof BackupKind.Volume });

export interface BackupDeletion<TBackup extends RecurringBackup> {
	backup: TBackup;
	deleteFiles: boolean;
}

const PROBE_SERVICE = { path: { serviceId: '' } } as const;
const PROBE_BACKUP = { path: { backupId: '' } } as const;
const PROBE_ARCHIVE = { path: { volumeArchiveId: '' } } as const;

const SERVICE_BACKUP_KEYS: readonly QueryKey[] = [
	listOrganizationBackupsQueryKey(),
	operationQueryKey(listServiceBackupsQueryKey(PROBE_SERVICE)),
	operationQueryKey(listServiceBackupRunsQueryKey(PROBE_BACKUP)),
	operationQueryKey(listServiceBackupFilesQueryKey(PROBE_BACKUP)),
];

const VOLUME_ARCHIVE_KEYS: readonly QueryKey[] = [
	listOrganizationVolumeArchivesQueryKey(),
	operationQueryKey(listVolumeArchivesQueryKey(PROBE_SERVICE)),
	operationQueryKey(listVolumeArchiveRunsQueryKey(PROBE_ARCHIVE)),
	operationQueryKey(listVolumeArchiveFilesQueryKey(PROBE_ARCHIVE)),
];

const BACKUP_KIND_KEYS: Readonly<Record<BackupKind, readonly QueryKey[]>> = {
	[BackupKind.Database]: SERVICE_BACKUP_KEYS,
	[BackupKind.Volume]: VOLUME_ARCHIVE_KEYS,
};

export const BACKUP_RUN_KEYS: readonly QueryKey[] = [
	...SERVICE_BACKUP_KEYS,
	...VOLUME_ARCHIVE_KEYS,
];

export function serviceBackupsQueryOptions(serviceId: string) {
	return listServiceBackupsOptions({ path: { serviceId } });
}

export function volumeArchivesQueryOptions(serviceId: string) {
	return listVolumeArchivesOptions({ path: { serviceId } });
}

export function allDatabaseBackupsQueryOptions() {
	return {
		...allPagesOptions(
			listOrganizationBackupsQueryKey(),
			async (cursor, signal) =>
				(await listOrganizationBackups({ query: { cursor }, signal })).data
		),
		select: (backups: ServiceBackupListItem[]): ListedBackup[] =>
			backups.map((backup) => ({ ...backup, kind: BackupKind.Database })),
	};
}

export function allVolumeArchivesQueryOptions() {
	return {
		...allPagesOptions(
			listOrganizationVolumeArchivesQueryKey(),
			async (cursor, signal) =>
				(await listOrganizationVolumeArchives({ query: { cursor }, signal }))
					.data
		),
		select: (archives: VolumeArchiveListItem[]): ListedBackup[] =>
			archives.map((archive) => ({ ...archive, kind: BackupKind.Volume })),
	};
}

export function backupFilesQueryOptions(
	kind: BackupKind,
	backupId: string,
	search: string
) {
	const query = { search };
	const forDatabase = { path: { backupId }, query };
	const forVolume = { path: { volumeArchiveId: backupId }, query };
	const queryKey: QueryKey =
		kind === BackupKind.Database
			? listServiceBackupFilesQueryKey(forDatabase)
			: listVolumeArchiveFilesQueryKey(forVolume);
	return queryOptions({
		queryKey,
		queryFn: async ({ signal }) =>
			kind === BackupKind.Database
				? (await listServiceBackupFiles({ ...forDatabase, signal })).data
				: (await listVolumeArchiveFiles({ ...forVolume, signal })).data,
	});
}

export function backupRunsQueryOptions(kind: BackupKind, backupId: string) {
	const forDatabase = { path: { backupId } };
	const forVolume = { path: { volumeArchiveId: backupId } };
	const queryKey: QueryKey =
		kind === BackupKind.Database
			? listServiceBackupRunsQueryKey(forDatabase)
			: listVolumeArchiveRunsQueryKey(forVolume);
	return queryOptions({
		queryKey,
		queryFn: async ({ signal }) =>
			kind === BackupKind.Database
				? (await listServiceBackupRuns({ ...forDatabase, signal })).data
				: (await listVolumeArchiveRuns({ ...forVolume, signal })).data,
	});
}

export function backupDownloadMutationOptions(
	kind: BackupKind,
	backupId: string
) {
	return mutationOptions({
		mutationFn: async (file: string) =>
			kind === BackupKind.Database
				? (
						await getServiceBackupDownloadUrl({
							path: { backupId },
							query: { file },
						})
					).data.url
				: (
						await getVolumeArchiveDownloadUrl({
							path: { volumeArchiveId: backupId },
							query: { file },
						})
					).data.url,
		meta: { failure: 'Failed to download the file' },
	});
}

export function runBackupMutationOptions(kind: BackupKind) {
	return mutationOptions({
		mutationFn: async ({ id }: RecurringBackup) =>
			kind === BackupKind.Database
				? (await runServiceBackup({ path: { backupId: id } })).data
				: (await runVolumeArchive({ path: { volumeArchiveId: id } })).data,
		meta: {
			invalidates: BACKUP_KIND_KEYS[kind],
			success: 'Backup started',
			failure: 'Failed to start the backup',
		},
	});
}

const CREATED_META = {
	success: 'Backup created',
	failure: 'Failed to create the backup',
} as const;
const UPDATED_META = {
	success: 'Backup updated',
	failure: 'Failed to update the backup',
} as const;
const DELETED_META = {
	success: 'Backup deleted',
	failure: 'Failed to delete the backup',
} as const;

export function createServiceBackupMutationOptions(serviceId: string) {
	return mutationOptions({
		mutationFn: async (body: CreateServiceBackup) =>
			(await createServiceBackup({ path: { serviceId }, body })).data,
		meta: { invalidates: SERVICE_BACKUP_KEYS, ...CREATED_META },
	});
}

export function updateServiceBackupMutationOptions() {
	return mutationOptions({
		mutationFn: async ({
			id,
			body,
		}: {
			id: string;
			body: UpdateServiceBackup;
		}) => (await updateServiceBackup({ path: { backupId: id }, body })).data,
		meta: { invalidates: SERVICE_BACKUP_KEYS, ...UPDATED_META },
	});
}

export function deleteServiceBackupMutationOptions() {
	return mutationOptions({
		mutationFn: async ({
			backup,
			deleteFiles,
		}: BackupDeletion<ServiceBackup>) => {
			await deleteServiceBackup({
				path: { backupId: backup.id },
				query: { deleteFiles: String(deleteFiles) },
			});
			return backup;
		},
		meta: { invalidates: SERVICE_BACKUP_KEYS, ...DELETED_META },
	});
}

export function createVolumeArchiveMutationOptions(serviceId: string) {
	return mutationOptions({
		mutationFn: async (body: CreateVolumeArchive) =>
			(await createVolumeArchive({ path: { serviceId }, body })).data,
		meta: { invalidates: VOLUME_ARCHIVE_KEYS, ...CREATED_META },
	});
}

export function updateVolumeArchiveMutationOptions() {
	return mutationOptions({
		mutationFn: async ({
			id,
			body,
		}: {
			id: string;
			body: UpdateVolumeArchive;
		}) =>
			(await updateVolumeArchive({ path: { volumeArchiveId: id }, body })).data,
		meta: { invalidates: VOLUME_ARCHIVE_KEYS, ...UPDATED_META },
	});
}

export function deleteVolumeArchiveMutationOptions() {
	return mutationOptions({
		mutationFn: async ({
			backup,
			deleteFiles,
		}: BackupDeletion<VolumeArchive>) => {
			await deleteVolumeArchive({
				path: { volumeArchiveId: backup.id },
				query: { deleteFiles: String(deleteFiles) },
			});
			return backup;
		},
		meta: { invalidates: VOLUME_ARCHIVE_KEYS, ...DELETED_META },
	});
}
