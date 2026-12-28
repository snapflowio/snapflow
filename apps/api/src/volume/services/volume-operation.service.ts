/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode, TransactionPropagation } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { ConflictException, Injectable } from '@nestjs/common';
import { PlacementBillingCapacityService } from '../../billing/services/placement/placement-billing-capacity.service';
import { CommonErrorCode } from '../../common/enums/common-error-code.enum';
import {
	apiError,
	commonApiError,
} from '../../common/utils/error/api-error.util';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { Machine } from '../../machine/entities/machine.entity';
import { JobType } from '../../machine-job/enums/job-type.enum';
import { ResourceType } from '../../machine-job/enums/resource-type.enum';
import { JobService } from '../../machine-job/services/job.service';
import type { StoredJobPayload } from '../../machine-job/types/stored-job-payload.types';
import {
	IDLE_VOLUME_STATES,
	VOLUME_FILESYSTEM,
} from '../constants/volume.constants';
import type { UpdateVolumeDto } from '../dto/update-volume.dto';
import { StaleVolumeCopy } from '../entities/stale-volume-copy.entity';
import { Volume } from '../entities/volume.entity';
import { VolumeBackup } from '../entities/volume-backup.entity';
import { VolumeErrorCode } from '../enums/volume-error-code.enum';
import { VolumeState } from '../enums/volume-state.enum';
import { VolumeNotFoundException } from '../exceptions/volume-not-found.exception';
import { backupTrailsMachine } from '../utils/backup-age.util';
import { resetVolumeBackupAlert } from '../utils/volume-backup-failure.util';
import { changeVolumeHome } from '../utils/volume-home.util';
import { VolumeBackupService } from './volume-backup.service';
import { VolumeResizeService } from './volume-resize.service';
import { VolumeRestorePlacementService } from './volume-restore-placement.service';

type RestoreVolumePayload = NonNullable<StoredJobPayload['restoreVolume']>;

function assertRestorable(volume: Volume): asserts volume is Volume & {
	backupArtifactId: string;
	backupGeneration: number;
} {
	if (!volume.backupArtifactId || !volume.backupGeneration) {
		throw new ConflictException(
			apiError(
				VolumeErrorCode.BACKUP_MISSING,
				`Volume ${volume.id} has no completed backup yet. Wait for a backup to finish, then restore.`
			)
		);
	}
	if (volume.activeAttachmentId) {
		throw new ConflictException(
			apiError(
				VolumeErrorCode.IN_USE,
				'The volume is attached to a sandbox or service. Detach it, then restore it.'
			)
		);
	}
	if (!IDLE_VOLUME_STATES.includes(volume.state)) {
		throw new ConflictException(
			apiError(
				VolumeErrorCode.NOT_READY,
				`Volume ${volume.id} cannot be restored in its current state. Wait for its current operation to finish, then try again.`
			)
		);
	}
}

@Injectable()
export class VolumeOperationService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly jobService: JobService,
		private readonly restorePlacement: VolumeRestorePlacementService,
		private readonly funding: PlacementBillingCapacityService,
		private readonly volumeBackupService: VolumeBackupService,
		private readonly resizes: VolumeResizeService,
		private readonly config: TypedConfigService
	) {}

	async update(volumeId: string, request: UpdateVolumeDto): Promise<Volume> {
		return this.entityManager.transactional(
			async (manager): Promise<Volume> => {
				const volume = await manager.findOne(
					Volume,
					{ id: volumeId },
					{ lockMode: LockMode.PESSIMISTIC_WRITE }
				);
				if (!volume) {
					throw new VolumeNotFoundException(volumeId);
				}
				if (request.targetSizeGiB !== undefined) {
					await this.resizes.resizeDetached(
						manager,
						volume,
						request.targetSizeGiB
					);
				}
				if (request.backupEnabled !== undefined) {
					if (volume.backupEnabled !== request.backupEnabled) {
						resetVolumeBackupAlert(volume);
					}
					volume.backupEnabled = request.backupEnabled;
					volume.backupRetryAt = null;
				}
				return volume;
			},
			{ propagation: TransactionPropagation.REQUIRED }
		);
	}

	async restore(volumeId: string, manager: EntityManager): Promise<Volume> {
		const current = await manager.findOne(Volume, { id: volumeId });
		if (!current) {
			throw new VolumeNotFoundException(volumeId);
		}
		assertRestorable(current);

		const machineId = await this.restorePlacement.chooseMachine(
			manager,
			current
		);
		const { backupGeneration } = current;
		const backup = await this.volumeBackupService.createRestoreRequest(
			volumeId,
			current.backupArtifactId
		);

		const volume = await manager.findOne(
			Volume,
			{ id: volumeId },
			{ lockMode: LockMode.PESSIMISTIC_WRITE }
		);
		if (!volume) {
			throw new VolumeNotFoundException(volumeId);
		}
		if (
			volume.activeAttachmentId ||
			!IDLE_VOLUME_STATES.includes(volume.state) ||
			volume.backupArtifactId !== backup.manifest.artifactId ||
			volume.backupGeneration !== backupGeneration
		) {
			throw new ConflictException(
				commonApiError(CommonErrorCode.RESOURCE_MODIFIED)
			);
		}
		await this.queueRestore(manager, volume, machineId, {
			backup,
			backupGeneration,
		});
		return volume;
	}

	async deleteOldDisks(volumeId: string): Promise<void> {
		await this.entityManager.nativeUpdate(
			StaleVolumeCopy,
			{ volumeId, kept: true },
			{ kept: false, nextAttemptAt: await databaseNow(this.entityManager) }
		);
	}

	async restoreTo(
		manager: EntityManager,
		volume: Volume,
		{ artifactId, backupGeneration }: VolumeBackup,
		machineId: string
	): Promise<void> {
		volume.backupArtifactId = artifactId;
		volume.backupGeneration = backupGeneration;
		assertRestorable(volume);
		await this.queueRestore(manager, volume, machineId, {
			backup: await this.volumeBackupService.createRestoreRequest(
				volume.id,
				artifactId
			),
			backupGeneration,
		});
	}

	private async queueRestore(
		manager: EntityManager,
		volume: Volume,
		machineId: string,
		source: Pick<RestoreVolumePayload, 'backup' | 'backupGeneration'>
	): Promise<void> {
		await this.assertFunded(manager, volume, machineId, volume.sizeGiB);
		await this.jobService.createJob(
			manager,
			JobType.RESTORE_VOLUME,
			machineId,
			ResourceType.VOLUME,
			volume.id,
			{
				restoreVolume: {
					sizeGiB: volume.sizeGiB,
					filesystem: VOLUME_FILESYSTEM,
					...source,
				},
			}
		);
		await changeVolumeHome(
			manager,
			volume,
			machineId,
			await this.isNewerThan(manager, volume, source.backup.manifest.artifactId)
		);
		volume.state = VolumeState.RESTORING;
		volume.errorReason = null;
	}

	private async isNewerThan(
		manager: EntityManager,
		{ id: volumeId, homeMachineId, state, attachmentGeneration }: Volume,
		artifactId: string
	): Promise<boolean> {
		if (!homeMachineId || state !== VolumeState.READY) return false;
		const backup = await manager.findOneOrFail(VolumeBackup, {
			artifactId,
			volumeId,
		});
		const savedWhileDetached =
			backup.workloadId === volumeId &&
			backup.attachmentGeneration === attachmentGeneration;
		if (savedWhileDetached) return false;
		return backupTrailsMachine(
			backup.completedAt ?? null,
			await manager.findOneOrFail(Machine, { id: homeMachineId }),
			this.config.getOrThrow('volumeBackup.intervalSeconds')
		);
	}

	private async assertFunded(
		manager: EntityManager,
		{ id: volumeId, organizationId }: Volume,
		machineId: string,
		sizeGiB: number
	): Promise<void> {
		if (!organizationId) return;
		await this.funding.assertVolumeFunded(manager, {
			organizationId,
			volumeId,
			machineId,
			sizeGiB,
		});
	}
}
