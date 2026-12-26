/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode, TransactionPropagation } from '@mikro-orm/core';
import { CreateRequestContext } from '@mikro-orm/decorators/legacy';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { settleSequentially } from '../../common/utils/concurrency/sequential-async.util';
import { errorMessage } from '../../common/utils/error/error.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { ObjectStorageService } from '../../object-storage/services/object-storage.service';
import {
	VOLUME_BACKUP,
	VOLUME_BACKUP_RETENTION,
} from '../constants/volume-backup.constants';
import { Volume } from '../entities/volume.entity';
import { VolumeBackup } from '../entities/volume-backup.entity';
import { VolumeBackupState } from '../enums/volume-backup-state.enum';
import { VolumeState } from '../enums/volume-state.enum';
import {
	orphanedPendingBackupIds,
	volumesWithPrunableBackups,
} from '../queries/volume-backup-retention.query';
import { VolumeBackupService } from '../services/volume-backup.service';
import { VolumeBackupObjectService } from '../services/volume-backup-object.service';
import {
	volumeBackupObjectKeys,
	volumeBackupPrefix,
} from '../utils/volume-backup-object-key.util';
import {
	planDeletedVolumeBackups,
	planVolumeBackupRetention,
	uploadsClosedBefore,
	type VolumeBackupRetentionPlan,
} from '../utils/volume-backup-retention.util';

const NONE_EXPIRED: ReadonlySet<string> = new Set();

interface RetentionWork {
	plan: VolumeBackupRetentionPlan;
	deletedVolumePrefix?: string;
}

@Injectable()
export class VolumeBackupRetentionManager {
	private readonly logger = new Logger(VolumeBackupRetentionManager.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly objectStorageService: ObjectStorageService,
		private readonly volumeBackups: VolumeBackupService,
		private readonly objects: VolumeBackupObjectService
	) {}

	get em(): EntityManager {
		return this.entityManager;
	}

	@CreateRequestContext()
	async pruneVolumeBackups(): Promise<void> {
		await this.sealUploadedBackups();
		const rows = await volumesWithPrunableBackups(this.entityManager);
		await settleSequentially(rows, async ({ volumeId }) => {
			try {
				await this.pruneVolume(volumeId);
			} catch (error) {
				this.logger.error(
					`Failed to prune backups of volume ${volumeId}: ${errorMessage(error)}`
				);
			}
		});
	}

	async pruneVolume(
		volumeId: string,
		expired: ReadonlySet<string> = NONE_EXPIRED
	): Promise<void> {
		const work = await this.planVolume(volumeId, expired);
		if (!work) return;
		const { pruneManifests, retireBackups, deleteBackups } = work.plan;
		if (work.deletedVolumePrefix) {
			await this.objectStorageService.deletePrefix(work.deletedVolumePrefix);
		} else {
			await this.objectStorageService.deleteObjects([
				...pruneManifests.map(
					(backup) => volumeBackupObjectKeys(backup).manifest
				),
				...[...retireBackups, ...deleteBackups].flatMap((backup) => {
					const keys = volumeBackupObjectKeys(backup);
					return [keys.pack, keys.manifest];
				}),
			]);
		}
		await this.entityManager.transactional(
			async (manager) => {
				const now = await databaseNow(manager);
				if (pruneManifests.length > 0) {
					await manager.nativeUpdate(
						VolumeBackup,
						{
							artifactId: {
								$in: pruneManifests.map(({ artifactId }) => artifactId),
							},
							prunedAt: null,
						},
						{ prunedAt: now }
					);
				}
				if (retireBackups.length > 0) {
					await manager.nativeUpdate(
						VolumeBackup,
						{
							artifactId: {
								$in: retireBackups.map(({ artifactId }) => artifactId),
							},
							state: { $ne: VolumeBackupState.ERROR },
						},
						{
							state: VolumeBackupState.ERROR,
							errorReason: VOLUME_BACKUP.RETIRED_REASON,
							updatedAt: now,
						}
					);
				}
				if (deleteBackups.length > 0) {
					await manager.nativeDelete(VolumeBackup, {
						artifactId: {
							$in: deleteBackups.map(({ artifactId }) => artifactId),
						},
						state: { $ne: VolumeBackupState.PENDING },
					});
				}
			},
			{ propagation: TransactionPropagation.REQUIRED }
		);
	}

	private async sealUploadedBackups(): Promise<void> {
		const closedBefore = uploadsClosedBefore(
			await databaseNow(this.entityManager)
		);
		const backups = await this.entityManager.find(
			VolumeBackup,
			{
				state: VolumeBackupState.COMPLETED,
				sealedAt: null,
				completedAt: { $lte: closedBefore },
			},
			{
				orderBy: { completedAt: 'ASC' },
				limit: VOLUME_BACKUP_RETENTION.SEAL_BATCH_SIZE,
			}
		);
		await settleSequentially(backups, async (backup) => {
			const { artifactId } = backup;
			try {
				const { packBytes, manifestBytes } = await this.objects.stored(backup);
				const sealedAt = await databaseNow(this.entityManager);
				await this.entityManager.nativeUpdate(
					VolumeBackup,
					{ artifactId, state: VolumeBackupState.COMPLETED, sealedAt: null },
					{
						packSizeBytes: String(packBytes ?? 0),
						manifestSizeBytes: String(manifestBytes ?? 0),
						sealedAt,
						updatedAt: sealedAt,
					}
				);
			} catch (error) {
				this.logger.error(
					`Failed to seal backup ${artifactId}: ${errorMessage(error)}`
				);
			}
		});
	}

	private async settleOrphanedBackups(
		manager: EntityManager,
		volume: Volume,
		backups: readonly VolumeBackup[]
	): Promise<void> {
		const orphaned = new Set(
			await orphanedPendingBackupIds(manager, volume.id)
		);
		if (orphaned.size === 0) return;
		for (const backup of backups) {
			if (!orphaned.has(backup.artifactId)) continue;
			backup.state = VolumeBackupState.ERROR;
			backup.errorReason = VOLUME_BACKUP.ORPHANED_REASON;
		}
		await this.volumeBackups.reconcileBackupStates(manager, [volume]);
		this.logger.warn(
			`Settled ${orphaned.size} orphaned pending backups of volume ${volume.id}`
		);
	}

	private async planVolume(
		volumeId: string,
		expired: ReadonlySet<string>
	): Promise<RetentionWork | null> {
		return this.entityManager.transactional(
			async (manager): Promise<RetentionWork | null> => {
				const volume = await manager.findOne(
					Volume,
					{ id: volumeId },
					{ lockMode: LockMode.PESSIMISTIC_WRITE }
				);
				const backups = await manager.find(VolumeBackup, { volumeId });
				if (!volume || backups.length === 0) {
					return null;
				}
				const closedBefore = uploadsClosedBefore(await databaseNow(manager));
				if (volume.state === VolumeState.DELETED) {
					return {
						deletedVolumePrefix: volumeBackupPrefix(backups[0]),
						plan: planDeletedVolumeBackups(backups, closedBefore),
					};
				}
				await this.settleOrphanedBackups(manager, volume, backups);
				if (volume.state === VolumeState.RESTORING) {
					return {
						plan: planVolumeBackupRetention(
							volume,
							backups,
							NONE_EXPIRED,
							closedBefore
						),
					};
				}
				if (volume.backupArtifactId && expired.has(volume.backupArtifactId)) {
					volume.backupArtifactId = null;
					volume.lastBackupAt = null;
					if (volume.backupState === VolumeBackupState.COMPLETED) {
						volume.backupState = VolumeBackupState.NONE;
					}
				}
				return {
					plan: planVolumeBackupRetention(
						volume,
						backups,
						expired,
						closedBefore
					),
				};
			},
			{ propagation: TransactionPropagation.REQUIRED }
		);
	}
}
