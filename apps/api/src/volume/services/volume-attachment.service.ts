/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { LockMode, TransactionPropagation } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import {
	ConflictException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import { apiError } from '../../common/utils/error/api-error.util';
import { JobService } from '../../machine-job/services/job.service';
import { VOLUME_BACKUP } from '../constants/volume-backup.constants';
import { Volume } from '../entities/volume.entity';
import { VolumeErrorCode } from '../enums/volume-error-code.enum';
import { VolumeState } from '../enums/volume-state.enum';
import { yieldingBackupJobId } from '../queries/yielding-backup-job.query';
import { isOnlyInBackup } from '../utils/volume-home.util';
import { VolumeResizeService } from './volume-resize.service';

interface AttachmentClaim {
	workloadId: string;
	machineId: string;
}

function isHeldBy(volume: Volume, claim: AttachmentClaim): boolean {
	return (
		volume.activeAttachmentId === claim.workloadId &&
		volume.activeMachineId === claim.machineId &&
		Boolean(volume.fencingToken)
	);
}

function claimVolume(volume: Volume, claim: AttachmentClaim): void {
	if (isOnlyInBackup(volume)) {
		throw new ConflictException(
			apiError(
				VolumeErrorCode.NOT_READY,
				`The data of volume ${volume.id} is only in its backup. Restore the volume, then attach it.`
			)
		);
	}
	if (volume.state !== VolumeState.READY) {
		throw new ConflictException(
			apiError(
				VolumeErrorCode.NOT_READY,
				`Volume ${volume.id} is not ready yet. Wait until it is ready, then attach it.`
			)
		);
	}
	if (isHeldBy(volume, claim)) {
		return;
	}
	if (volume.activeAttachmentId) {
		throw new ConflictException(
			apiError(
				VolumeErrorCode.IN_USE,
				volume.activeAttachmentId === volume.id
					? `A backup of volume ${volume.id} is running. Wait until it is finished, then attach the volume.`
					: `Volume ${volume.id} is already in use elsewhere. Detach it there first.`
			)
		);
	}
	if (volume.homeMachineId && volume.homeMachineId !== claim.machineId) {
		throw new ConflictException(
			apiError(
				VolumeErrorCode.PINNED_TO_MACHINE,
				`Volume ${volume.id} is stored on machine ${volume.homeMachineId}. Use that machine, or restore the volume from a backup to move it.`
			)
		);
	}
	volume.homeMachineId = claim.machineId;
	volume.activeAttachmentId = claim.workloadId;
	volume.activeMachineId = claim.machineId;
	volume.attachmentGeneration += 1;
	volume.backupRetryAt = null;
	volume.fencingToken = randomUUID();
}

function releaseVolume(volume: Volume): void {
	volume.activeAttachmentId = null;
	volume.activeMachineId = null;
	volume.fencingToken = null;
}

@Injectable()
export class VolumeAttachmentService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly resizes: VolumeResizeService,
		private readonly jobs: JobService
	) {}

	async claimAttachments(
		workloadId: string,
		machineId: string,
		volumeIds: string[]
	): Promise<Map<string, Volume>> {
		const uniqueVolumeIds = [...new Set(volumeIds)];
		if (uniqueVolumeIds.length === 0) {
			return new Map();
		}

		return this.entityManager.transactional(
			async (manager) => {
				const volumes = await manager.find(
					Volume,
					{ id: { $in: uniqueVolumeIds } },
					{
						orderBy: { id: 'ASC' },
						lockMode: LockMode.PESSIMISTIC_WRITE,
					}
				);
				if (volumes.length !== uniqueVolumeIds.length) {
					throw new NotFoundException(
						apiError(
							VolumeErrorCode.NOT_FOUND,
							'One or more volumes were not found. Check the volume IDs or names; they may have been deleted.'
						)
					);
				}

				for (const volume of volumes) {
					await this.endYieldingBackup(manager, volume);
					claimVolume(volume, { workloadId, machineId });
				}
				return new Map(volumes.map((volume) => [volume.id, volume]));
			},
			{ propagation: TransactionPropagation.REQUIRED }
		);
	}

	private async endYieldingBackup(
		manager: EntityManager,
		volume: Volume
	): Promise<void> {
		if (
			volume.state !== VolumeState.READY ||
			volume.activeAttachmentId !== volume.id ||
			!volume.activeMachineId ||
			!volume.fencingToken
		) {
			return;
		}
		const jobId = await yieldingBackupJobId(manager, {
			volumeId: volume.id,
			machineId: volume.activeMachineId,
			fencingToken: volume.fencingToken,
		});
		if (!jobId) return;
		await this.jobs.cancel(manager, jobId, VOLUME_BACKUP.YIELDED_REASON);
		releaseVolume(volume);
	}

	async releaseAttachments(
		manager: EntityManager,
		workloadId: string
	): Promise<void> {
		const volumes = await manager.find(
			Volume,
			{ activeAttachmentId: workloadId },
			{ orderBy: { id: 'ASC' }, lockMode: LockMode.PESSIMISTIC_WRITE }
		);
		for (const volume of volumes) {
			releaseVolume(volume);
			const resize = await this.resizes.dueOnRelease(manager, volume);
			if (!resize) continue;
			this.claimCustody(volume, resize.machineId);
			await this.resizes.start(manager, volume, resize.targetSizeGiB);
		}
	}

	claimCustody(volume: Volume, machineId: string): void {
		claimVolume(volume, { workloadId: volume.id, machineId });
	}

	async releaseCustody(
		manager: EntityManager,
		volumeId: string,
		fencingToken: string
	): Promise<void> {
		const volume = await manager.findOne(
			Volume,
			{ id: volumeId, activeAttachmentId: volumeId, fencingToken },
			{ lockMode: LockMode.PESSIMISTIC_WRITE }
		);
		if (volume) {
			releaseVolume(volume);
		}
	}
}
