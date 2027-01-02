/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomBytes, randomUUID } from 'node:crypto';
import {
	type FilterQuery,
	LockMode,
	TransactionPropagation,
} from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import type { VolumeBackupResult } from '../../machine/dto/contract/job-result.dto';
import { JobStatus } from '../../machine-job/enums/job-status.enum';
import type {
	RestoreVolumeBackupReference,
	VolumeBackupReference,
} from '../../machine-job/types/stored-job-payload.types';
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
import { recordVolumeBackupFailure } from '../utils/volume-backup-failure.util';
import {
	assertActiveBackupFence,
	backupFenceKey,
} from '../utils/volume-backup-fence.util';
import type { StoredBackupSizes } from '../utils/volume-backup-object.util';
import { VolumeBackupDataKeyService } from './volume-backup-data-key.service';
import { VolumeBackupObjectService } from './volume-backup-object.service';

type FencedVolume = Volume & { fencingToken: string };

@Injectable()
export class VolumeBackupService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly dataKeys: VolumeBackupDataKeyService,
		private readonly objects: VolumeBackupObjectService
	) {}

	async prepareForWorkload(
		workloadId: string,
		machineId: string,
		organizationId: string,
		volumeIds: string[]
	): Promise<VolumeBackupReference[]> {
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
						workloadId,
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
				const requests: VolumeBackupReference[] = [];
				for (const volume of volumes) {
					assertActiveBackupFence(
						volume,
						workloadId,
						machineId,
						organizationId
					);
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
							workloadId,
							machineId,
							organizationId,
							maximumByVolumeId.get(volume.id) ?? volume.backupGeneration ?? 0,
							link
						);
					requests.push(this.backupReference(volume, backup, link.base));
					volume.backupState = VolumeBackupState.PENDING;
				}
				return requests;
			},
			{ propagation: TransactionPropagation.REQUIRED }
		);
	}

	async applyJobCompletion(
		job: VolumeBackupJob,
		requests: readonly VolumeBackupReference[],
		results: readonly VolumeBackupResult[]
	): Promise<void> {
		if (requests.length === 0) {
			return;
		}
		const stored = await this.storedSizes(results);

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
				const settledAt = await databaseNow(manager);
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
						applyFailedBackup(settled, settledAt);
					} else {
						applyCompletedBackup(
							settled,
							resultByArtifactId.get(request.artifactId),
							stored.get(request.artifactId),
							completedById,
							settledAt
						);
					}
				}
				await this.reconcileBackupStates(manager, volumes);
			},
			{ propagation: TransactionPropagation.REQUIRED }
		);
	}

	private async storedSizes(
		results: readonly VolumeBackupResult[]
	): Promise<StoredBackupSizes> {
		if (results.length === 0) return new Map();
		const backups = await this.entityManager.fork().find(VolumeBackup, {
			artifactId: { $in: results.map(({ artifactId }) => artifactId) },
		});
		return this.objects.storedSizes(backups);
	}

	async reconcileBackupStates(
		manager: EntityManager,
		volumes: readonly Volume[]
	): Promise<void> {
		await manager.flush();
		const pending = await manager.find(VolumeBackup, {
			volumeId: { $in: volumes.map(({ id }) => id) },
			state: VolumeBackupState.PENDING,
		});
		const stillPending = new Set(pending.map(({ volumeId }) => volumeId));
		for (const volume of volumes) {
			if (stillPending.has(volume.id)) {
				volume.backupState = VolumeBackupState.PENDING;
			} else if (volume.backupState === VolumeBackupState.PENDING) {
				recordVolumeBackupFailure(
					volume,
					VOLUME_BACKUP.ORPHANED_REASON,
					await databaseNow(manager)
				);
			}
		}
	}

	async createRestoreRequest(
		volumeId: string,
		artifactId: string
	): Promise<RestoreVolumeBackupReference> {
		const backup = await this.entityManager.findOne(VolumeBackup, {
			artifactId,
			volumeId,
			state: VolumeBackupState.COMPLETED,
			prunedAt: null,
		});
		if (!backup) {
			throw new Error(`Volume backup ${artifactId} is incomplete`);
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
		return {
			manifest: { artifactId: backup.artifactId },
			packs: packs.map(({ artifactId }) => ({ artifactId })),
			expectedVolumeSizeBytes: Number(backup.expectedVolumeSizeBytes),
		};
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

	private backupReference(
		volume: FencedVolume,
		backup: VolumeBackup,
		base: VolumeBackup | null
	): VolumeBackupReference {
		return {
			volumeId: volume.id,
			artifactId: backup.artifactId,
			attachmentGeneration: volume.attachmentGeneration,
			fencingToken: volume.fencingToken,
			backupGeneration: backup.backupGeneration,
			base: base ? { artifactId: base.artifactId } : undefined,
		};
	}

	private createPendingBackup(
		manager: EntityManager,
		volume: FencedVolume,
		workloadId: string,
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
				workloadId,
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
				hostMounted: false,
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
