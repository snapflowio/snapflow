/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomBytes, randomUUID } from 'node:crypto';
import { create } from '@bufbuild/protobuf';
import { timestampFromDate } from '@bufbuild/protobuf/wkt';
import {
	type FilterQuery,
	LockMode,
	TransactionPropagation,
} from '@mikro-orm/core';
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
	type VolumeBackupResult,
} from '@snapflow/machine-proto';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { JobStatus } from '../../machine-job/enums/job-status.enum';
import { OBJECT_CONTENT_TYPE } from '../../object-storage/constants/object-storage.constants';
import { UPLOAD_CREDENTIAL_LIFETIME_SECONDS } from '../../object-storage/constants/object-storage-credential.constants';
import { ObjectStorageService } from '../../object-storage/services/object-storage.service';
import { ObjectStorageCredentialService } from '../../object-storage/services/object-storage-credential.service';
import { VOLUME_BACKUP } from '../constants/volume-backup.constants';
import { Volume } from '../entities/volume.entity';
import { VolumeBackup } from '../entities/volume-backup.entity';
import { VolumeBackupState } from '../enums/volume-backup-state.enum';
import { maximumBackupGenerations } from '../queries/volume-backup-generation.query';
import {
	selectBackupBase,
	type VolumeBackupChainLink,
} from '../utils/volume-backup-chain.util';
import {
	applyCompletedBackup,
	applyFailedBackup,
	expectedVolumeSizeBytes,
	settledBackup,
	type VolumeBackupJob,
} from '../utils/volume-backup-completion.util';
import {
	assertActiveBackupFence,
	backupFenceKey,
} from '../utils/volume-backup-fence.util';
import {
	type VolumeBackupObjectKeys,
	volumeBackupObjectKeys,
} from '../utils/volume-backup-object-key.util';
import { VolumeBackupDataKeyService } from './volume-backup-data-key.service';

type FencedVolume = Volume & { fencingToken: string };

@Injectable()
export class VolumeBackupService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly objectStorageService: ObjectStorageService,
		private readonly uploadCredentials: ObjectStorageCredentialService,
		private readonly dataKeys: VolumeBackupDataKeyService
	) {}

	async prepareForSandbox(
		sandboxId: string,
		machineId: string,
		organizationId: string,
		volumeIds: string[]
	): Promise<VolumeBackupRequest[]> {
		const uniqueVolumeIds = [...new Set(volumeIds)];
		if (uniqueVolumeIds.length === 0) {
			return [];
		}

		return this.entityManager.transactional(
			async (manager) => {
				const { volumes, backups } = await this.lockBackupBatch(
					manager,
					uniqueVolumeIds,
					{
						volumeId: { $in: uniqueVolumeIds },
						sandboxId,
						machineId,
						state: VolumeBackupState.PENDING,
					}
				);
				if (volumes.length !== uniqueVolumeIds.length) {
					throw new Error('One or more volumes disappeared before backup');
				}
				const maximumByVolumeId = await maximumBackupGenerations(
					manager,
					uniqueVolumeIds
				);
				const baseById = await this.baseCandidates(manager, volumes, backups);
				const existingBackupByFence = new Map(
					backups.map((backup) => [
						backupFenceKey(
							backup.volumeId,
							backup.attachmentGeneration,
							backup.fencingToken
						),
						backup,
					])
				);
				const requests: VolumeBackupRequest[] = [];
				for (const volume of volumes) {
					assertActiveBackupFence(volume, sandboxId, machineId, organizationId);
					const existing = existingBackupByFence.get(
						backupFenceKey(
							volume.id,
							volume.attachmentGeneration,
							volume.fencingToken
						)
					);
					const link = existing
						? this.existingChainLink(existing, baseById)
						: selectBackupBase(
								volume.backupArtifactId
									? baseById.get(volume.backupArtifactId)
									: null,
								expectedVolumeSizeBytes(volume)
							);
					const backup =
						existing ??
						this.createPendingBackup(
							manager,
							volume,
							sandboxId,
							machineId,
							organizationId,
							maximumByVolumeId.get(volume.id) ?? volume.backupGeneration ?? 0,
							link
						);
					requests.push(await this.backupRequest(volume, backup, link.base));
					volume.backupState = VolumeBackupState.PENDING;
				}
				return requests;
			},
			{ propagation: TransactionPropagation.REQUIRED }
		);
	}

	async applyJobCompletion(
		job: VolumeBackupJob,
		requests: readonly VolumeBackupRequest[],
		results: readonly VolumeBackupResult[]
	): Promise<void> {
		if (requests.length === 0) {
			return;
		}

		await this.entityManager.transactional(
			async (manager) => {
				const { volumes, backups } = await this.lockBackupBatch(
					manager,
					[...new Set(requests.map(({ volumeId }) => volumeId))],
					{ artifactId: { $in: requests.map(({ artifactId }) => artifactId) } }
				);
				const backupByArtifactId = new Map(
					backups.map((backup) => [backup.artifactId, backup])
				);
				const volumeById = new Map(
					volumes.map((volume) => [volume.id, volume])
				);
				const resultByArtifactId = new Map(
					results.map((result) => [result.artifactId, result])
				);
				const completedById = await this.completedBackups(
					manager,
					results.flatMap((result) => result.referencedArtifactIds)
				);
				const completedAt = await databaseNow(manager);
				for (const request of requests) {
					const settled = settledBackup(
						job,
						request,
						backupByArtifactId,
						volumeById
					);
					if (!settled) {
						continue;
					}
					if (job.status === JobStatus.FAILED) {
						applyFailedBackup(settled);
					} else {
						applyCompletedBackup(
							settled,
							resultByArtifactId.get(request.artifactId),
							completedById,
							completedAt
						);
					}
				}
			},
			{ propagation: TransactionPropagation.REQUIRED }
		);
	}

	async createRestoreRequest(volumeId: string): Promise<RestoreVolumeBackup> {
		const volume = await this.entityManager.findOne(Volume, { id: volumeId });
		if (!volume?.backupArtifactId) {
			throw new Error(`Volume ${volumeId} has no completed portable backup`);
		}
		const backup = await this.entityManager.findOne(VolumeBackup, {
			artifactId: volume.backupArtifactId,
			volumeId,
			state: VolumeBackupState.COMPLETED,
			prunedAt: null,
		});
		if (!backup) {
			throw new Error(`Volume backup ${volume.backupArtifactId} is incomplete`);
		}
		const packById = await this.completedBackups(
			this.entityManager,
			backup.referencedArtifactIds
		);
		const packs = backup.referencedArtifactIds.map((artifactId) => {
			const pack = packById.get(artifactId);
			if (pack?.volumeId !== volumeId) {
				throw new Error(
					`Volume backup ${backup.artifactId} references missing pack ${artifactId}`
				);
			}
			return pack;
		});
		return create(RestoreVolumeBackupSchema, {
			manifest: await this.backupObject(backup, 'manifest'),
			packs: await Promise.all(
				packs.map((pack) => this.backupObject(pack, 'pack'))
			),
			expectedVolumeSizeBytes: BigInt(backup.expectedVolumeSizeBytes),
		});
	}

	private existingChainLink(
		backup: VolumeBackup,
		baseById: ReadonlyMap<string, VolumeBackup>
	): VolumeBackupChainLink {
		if (!backup.baseArtifactId) {
			return { base: null, chainDepth: backup.chainDepth };
		}
		const base = baseById.get(backup.baseArtifactId);
		if (!base) {
			throw new Error(
				`Base ${backup.baseArtifactId} of volume backup ${backup.artifactId} was not found`
			);
		}
		return { base, chainDepth: backup.chainDepth };
	}

	private async baseCandidates(
		manager: EntityManager,
		volumes: readonly Volume[],
		pendingBackups: readonly VolumeBackup[]
	): Promise<Map<string, VolumeBackup>> {
		const artifactIds = [
			...volumes.flatMap((volume) =>
				volume.backupArtifactId ? [volume.backupArtifactId] : []
			),
			...pendingBackups.flatMap((backup) =>
				backup.baseArtifactId ? [backup.baseArtifactId] : []
			),
		];
		return this.completedBackups(manager, artifactIds);
	}

	private async completedBackups(
		manager: EntityManager,
		artifactIds: readonly string[]
	): Promise<Map<string, VolumeBackup>> {
		const uniqueIds = [...new Set(artifactIds)];
		if (uniqueIds.length === 0) {
			return new Map();
		}
		const backups = await manager.find(VolumeBackup, {
			artifactId: { $in: uniqueIds },
			state: VolumeBackupState.COMPLETED,
		});
		return new Map(backups.map((backup) => [backup.artifactId, backup]));
	}

	private async lockBackupBatch(
		manager: EntityManager,
		volumeIds: readonly string[],
		backupWhere: FilterQuery<VolumeBackup>
	): Promise<{ volumes: Volume[]; backups: VolumeBackup[] }> {
		const volumes = await manager.find(
			Volume,
			{ id: { $in: [...volumeIds] } },
			{ orderBy: { id: 'ASC' }, lockMode: LockMode.PESSIMISTIC_WRITE }
		);
		const backups = await manager.find(VolumeBackup, backupWhere, {
			orderBy: { volumeId: 'ASC', backupGeneration: 'DESC' },
			lockMode: LockMode.PESSIMISTIC_WRITE,
		});
		return { volumes, backups };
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

	private async backupRequest(
		volume: FencedVolume,
		backup: VolumeBackup,
		base: VolumeBackup | null
	): Promise<VolumeBackupRequest> {
		const keys = volumeBackupObjectKeys(backup);
		const [packUpload, manifestUploadUrl, baseObject] = await Promise.all([
			this.packUpload(keys.pack),
			this.objectStorageService.createVolumeBackupUpload(keys.manifest),
			base ? this.backupObject(base, 'manifest') : undefined,
		]);
		return create(VolumeBackupRequestSchema, {
			volumeId: volume.id,
			artifactId: backup.artifactId,
			packUpload,
			manifestUploadUrl,
			dataKey: this.dataKeys.decrypt(backup),
			attachmentGeneration: volume.attachmentGeneration,
			fencingToken: volume.fencingToken,
			backupGeneration: backup.backupGeneration,
			base: baseObject,
		});
	}

	private createPendingBackup(
		manager: EntityManager,
		volume: FencedVolume,
		sandboxId: string,
		machineId: string,
		organizationId: string,
		maximumGeneration: number,
		link: VolumeBackupChainLink
	): VolumeBackup {
		const backupGeneration = maximumGeneration + 1;
		const artifactId = randomUUID();
		const dataKey = randomBytes(VOLUME_BACKUP.DATA_KEY_BYTES);
		try {
			const now = new Date();
			const backup = manager.create(VolumeBackup, {
				artifactId,
				volumeId: volume.id,
				organizationId,
				sandboxId,
				machineId,
				backupGeneration,
				attachmentGeneration: volume.attachmentGeneration,
				fencingToken: volume.fencingToken,
				baseArtifactId: link.base?.artifactId ?? null,
				chainDepth: link.chainDepth,
				dataKeyCiphertext: this.dataKeys.encrypt(
					dataKey,
					organizationId,
					artifactId,
					backupGeneration
				),
				state: VolumeBackupState.PENDING,
				packSizeBytes: null,
				manifestSizeBytes: null,
				changedBytes: null,
				referencedArtifactIds: [],
				expectedVolumeSizeBytes: expectedVolumeSizeBytes(volume),
				errorReason: null,
				completedAt: null,
				prunedAt: null,
				createdAt: now,
				updatedAt: now,
			});
			manager.persist(backup);
			return backup;
		} finally {
			dataKey.fill(0);
		}
	}
}
