/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { create } from '@bufbuild/protobuf';
import { timestampFromDate } from '@bufbuild/protobuf/wkt';
import type { FilterQuery } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import {
	type ObjectStorageUpload,
	ObjectStorageUploadSchema,
	type RestoreVolumeBackup,
	RestoreVolumeBackupSchema,
	type VolumeBackupObject,
	VolumeBackupObjectSchema,
	type VolumeBackupRequest,
	VolumeBackupRequestSchema,
} from '@snapflow/machine-proto';
import { OBJECT_CONTENT_TYPE } from '../../object-storage/constants/object-storage.constants';
import { UPLOAD_CREDENTIAL_LIFETIME_SECONDS } from '../../object-storage/constants/object-storage-credential.constants';
import { ObjectStorageService } from '../../object-storage/services/object-storage.service';
import { ObjectStorageCredentialService } from '../../object-storage/services/object-storage-credential.service';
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
		references: readonly VolumeBackupRequest[]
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
					this.objectStorageService.createVolumeBackupUpload(keys.manifest),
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
				return create(VolumeBackupRequestSchema, {
					volumeId: reference.volumeId,
					artifactId: reference.artifactId,
					packUpload,
					manifestUploadUrl,
					dataKey: this.dataKeys.decrypt(backup),
					attachmentGeneration: reference.attachmentGeneration,
					fencingToken: reference.fencingToken,
					backupGeneration: reference.backupGeneration,
					base,
				});
			})
		);
	}

	async restoreBackup(
		volumeId: string,
		reference: RestoreVolumeBackup | undefined
	): Promise<RestoreVolumeBackup> {
		const manifestId = reference?.manifest?.artifactId;
		if (!reference || !manifestId) {
			throw new Error(`Restore of volume ${volumeId} names no backup manifest`);
		}
		const backups = await this.backupsById(
			[manifestId, ...reference.packs.map(({ artifactId }) => artifactId)],
			{ volumeId, state: VolumeBackupState.COMPLETED }
		);
		const manifest = this.requireBackup(backups, manifestId, volumeId);
		if (manifest.prunedAt) {
			throw new Error(`Volume backup ${manifestId} was pruned`);
		}
		return create(RestoreVolumeBackupSchema, {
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
		});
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
		return create(VolumeBackupObjectSchema, {
			artifactId: backup.artifactId,
			downloadUrl: await this.objectStorageService.createVolumeBackupDownload(
				volumeBackupObjectKeys(backup)[object]
			),
			dataKey: this.dataKeys.decrypt(backup),
		});
	}

	private async packUpload(key: string): Promise<ObjectStorageUpload> {
		const credential = await this.uploadCredentials.issueUpload({
			keys: [key],
			ttlSeconds: UPLOAD_CREDENTIAL_LIFETIME_SECONDS.VOLUME_BACKUP_PACK,
		});
		return create(ObjectStorageUploadSchema, {
			...this.objectStorageService.location(),
			key,
			contentType: OBJECT_CONTENT_TYPE.VOLUME_BACKUP,
			accessKeyId: credential.accessKeyId,
			secretAccessKey: credential.secretAccessKey,
			sessionToken: credential.sessionToken,
			expiresAt: timestampFromDate(credential.expiresAt),
		});
	}
}
