/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { FilterQuery } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import type {
	RestoreVolumeBackup,
	VolumeBackupObject,
} from '../../machine/dto/contract/volume-attachment.dto';
import type {
	ObjectStorageUpload,
	VolumeBackupRequest,
} from '../../machine/dto/contract/volume-job-payload.dto';
import type {
	RestoreVolumeBackupReference,
	VolumeBackupReference,
} from '../../machine-job/types/stored-job-payload.types';
import {
	OBJECT_CONTENT_TYPE,
	PRESIGNED_URL_LIFETIME_SECONDS,
} from '../../object-storage/constants/object-storage.constants';
import { UPLOAD_CREDENTIAL_LIFETIME_SECONDS } from '../../object-storage/constants/object-storage-credential.constants';
import { ObjectStorageService } from '../../object-storage/services/object-storage.service';
import { ObjectStorageCredentialService } from '../../object-storage/services/object-storage-credential.service';
import { presignDownload } from '../../object-storage/utils/object-store.util';
import { VolumeBackup } from '../entities/volume-backup.entity';
import { VolumeBackupState } from '../enums/volume-backup-state.enum';
import {
	type VolumeBackupObjectKeys,
	volumeBackupObjectKeys,
} from '../utils/volume-backup-object-key.util';
import { VolumeBackupDataKeyService } from './volume-backup-data-key.service';

@Injectable()
export class VolumeBackupCredentialService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly objectStorageService: ObjectStorageService,
		private readonly uploadCredentials: ObjectStorageCredentialService,
		private readonly dataKeys: VolumeBackupDataKeyService
	) {}

	async backupRequests(
		references: readonly VolumeBackupReference[]
	): Promise<VolumeBackupRequest[]> {
		const backups = await this.backupsById(
			references.map(({ artifactId }) => artifactId)
		);
		const bases = await this.backupsById(
			references.flatMap(({ base }) => (base ? [base.artifactId] : [])),
			{ state: VolumeBackupState.COMPLETED }
		);
		return Promise.all(
			references.map(async (reference) => {
				const backup = this.requireBackup(
					backups,
					reference.artifactId,
					reference.volumeId
				);
				const keys = volumeBackupObjectKeys(backup);
				const [packUpload, manifestUploadUrl, base] = await Promise.all([
					this.packUpload(keys.pack),
					this.objectStorageService.createUpload(
						keys.manifest,
						OBJECT_CONTENT_TYPE.VOLUME_BACKUP,
						PRESIGNED_URL_LIFETIME_SECONDS.VOLUME_BACKUP
					),
					reference.base
						? this.backupObject(
								this.requireBackup(
									bases,
									reference.base.artifactId,
									reference.volumeId
								),
								'manifest'
							)
						: undefined,
				]);
				return {
					volumeId: reference.volumeId,
					artifactId: reference.artifactId,
					packUpload,
					manifestUploadUrl,
					dataKey: this.dataKeys.decrypt(backup),
					attachmentGeneration: reference.attachmentGeneration,
					fencingToken: reference.fencingToken,
					backupGeneration: reference.backupGeneration,
					base,
				};
			})
		);
	}

	async renewedBackupRequests(
		references: readonly VolumeBackupReference[]
	): Promise<VolumeBackupRequest[]> {
		const requests = await this.backupRequests(references);
		const artifactIds = [
			...new Set(references.map(({ artifactId }) => artifactId)),
		];
		const open = await this.entityManager.count(VolumeBackup, {
			artifactId: { $in: artifactIds },
			state: VolumeBackupState.PENDING,
		});
		if (open !== artifactIds.length) {
			throw new Error('A volume backup of the job is closed for upload');
		}
		return requests;
	}

	async restoreBackup(
		volumeId: string,
		reference: RestoreVolumeBackupReference
	): Promise<RestoreVolumeBackup> {
		const manifestId = reference.manifest.artifactId;
		const backups = await this.backupsById(
			[manifestId, ...reference.packs.map(({ artifactId }) => artifactId)],
			{ volumeId, state: VolumeBackupState.COMPLETED }
		);
		const manifest = this.requireBackup(backups, manifestId, volumeId);
		if (manifest.prunedAt) {
			throw new Error(`Volume backup ${manifestId} was pruned`);
		}
		return {
			manifest: await this.backupObject(manifest, 'manifest'),
			packs: await Promise.all(
				reference.packs.map(({ artifactId }) =>
					this.backupObject(
						this.requireBackup(backups, artifactId, volumeId),
						'pack'
					)
				)
			),
			expectedVolumeSizeBytes: reference.expectedVolumeSizeBytes,
		};
	}

	private async backupsById(
		artifactIds: readonly string[],
		where: FilterQuery<VolumeBackup> = {}
	): Promise<Map<string, VolumeBackup>> {
		if (artifactIds.length === 0) {
			return new Map();
		}
		const backups = await this.entityManager.find(VolumeBackup, {
			$and: [where, { artifactId: { $in: [...new Set(artifactIds)] } }],
		});
		return new Map(backups.map((backup) => [backup.artifactId, backup]));
	}

	private requireBackup(
		backups: ReadonlyMap<string, VolumeBackup>,
		artifactId: string,
		volumeId: string
	): VolumeBackup {
		const backup = backups.get(artifactId);
		if (backup?.volumeId !== volumeId) {
			throw new Error(
				`Volume backup ${artifactId} of volume ${volumeId} is not available`
			);
		}
		return backup;
	}

	private async backupObject(
		backup: VolumeBackup,
		object: keyof VolumeBackupObjectKeys
	): Promise<VolumeBackupObject> {
		return {
			artifactId: backup.artifactId,
			downloadUrl: await presignDownload(
				this.objectStorageService.storage(),
				volumeBackupObjectKeys(backup)[object],
				PRESIGNED_URL_LIFETIME_SECONDS.VOLUME_BACKUP
			),
			dataKey: this.dataKeys.decrypt(backup),
		};
	}

	private async packUpload(key: string): Promise<ObjectStorageUpload> {
		const credential = await this.uploadCredentials.issueUpload({
			keys: [key],
			ttlSeconds: UPLOAD_CREDENTIAL_LIFETIME_SECONDS.VOLUME_BACKUP_PACK,
		});
		return {
			...this.objectStorageService.location(),
			key,
			contentType: OBJECT_CONTENT_TYPE.VOLUME_BACKUP,
			accessKeyId: credential.accessKeyId,
			secretAccessKey: credential.secretAccessKey,
			sessionToken: credential.sessionToken,
			expiresAt: credential.expiresAt.toISOString(),
		};
	}
}
