/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	createDatabaseImport,
	type RestoreDatabase,
	type RestoreServiceBackup,
	type RestoreServiceVolume,
	type RestoreVolumeArchive,
	restoreDatabase,
	restoreServiceBackup,
	restoreServiceVolume,
	restoreVolumeArchive,
	type StartDatabaseImport,
	startDatabaseImport,
} from '@snapflow/api-client';
import { mutationOptions } from '@tanstack/svelte-query';
import { appMutationOptions } from '#lib/api/client/mutation-meta.ts';
import { uploadFile } from '#lib/api/client/upload-file.ts';

const RESTORE_META = {
	success: 'Restore started',
	failure: 'Failed to start the restore',
} as const;

export interface DatabaseImportRequest extends StartDatabaseImport {
	file: File;
	onProgress: (fraction: number) => void;
	signal: AbortSignal;
}

export function restoreServiceBackupMutationOptions(backupId: string) {
	return mutationOptions({
		mutationFn: async (body: RestoreServiceBackup) =>
			(await restoreServiceBackup({ path: { backupId }, body })).data,
		meta: RESTORE_META,
	});
}

export function restoreDatabaseMutationOptions(serviceId: string) {
	return mutationOptions({
		mutationFn: async (body: RestoreDatabase) =>
			(await restoreDatabase({ path: { serviceId }, body })).data,
		meta: RESTORE_META,
	});
}

export function restoreVolumeArchiveMutationOptions(volumeArchiveId: string) {
	return mutationOptions({
		mutationFn: async (body: RestoreVolumeArchive) =>
			(await restoreVolumeArchive({ path: { volumeArchiveId }, body })).data,
		meta: RESTORE_META,
	});
}

export function restoreServiceVolumeMutationOptions(serviceId: string) {
	return mutationOptions({
		mutationFn: async (body: RestoreServiceVolume) =>
			(await restoreServiceVolume({ path: { serviceId }, body })).data,
		meta: RESTORE_META,
	});
}

export function importDatabaseMutationOptions(serviceId: string) {
	return appMutationOptions({
		mutationFn: async ({
			file,
			onProgress,
			signal,
			databaseName,
			replaceExisting,
			...connection
		}: DatabaseImportRequest) => {
			const { data: upload } = await createDatabaseImport({
				path: { serviceId },
				body: { ...connection, sizeBytes: file.size },
				signal,
			});
			await uploadFile({
				url: upload.url,
				contentType: upload.contentType,
				file,
				onProgress,
				signal,
			});
			signal.throwIfAborted();
			return (
				await startDatabaseImport({
					path: { serviceId, importId: upload.importId },
					body: { ...connection, databaseName, replaceExisting },
				})
			).data;
		},
		meta: {
			success: 'Import started',
			failure: (_error, { signal }) =>
				signal.aborted ? undefined : 'Failed to import the dump',
		},
	});
}
