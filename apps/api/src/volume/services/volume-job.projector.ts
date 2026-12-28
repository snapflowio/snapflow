/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { addMilliseconds } from '../../common/utils/time.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { JobProjector } from '../../machine-job/decorators/job-projector.decorator';
import { Job } from '../../machine-job/entities/job.entity';
import { JobStatus } from '../../machine-job/enums/job-status.enum';
import { JobType } from '../../machine-job/enums/job-type.enum';
import { ResourceType } from '../../machine-job/enums/resource-type.enum';
import { JobService } from '../../machine-job/services/job.service';
import type {
	JobProjection,
	JobTypeProjector,
} from '../../machine-job/types/job-projection.types';
import { VOLUME_RESTORE_CAPACITY_RETRY } from '../constants/volume.constants';
import { StaleVolumeCopy } from '../entities/stale-volume-copy.entity';
import { Volume } from '../entities/volume.entity';
import { VolumeState } from '../enums/volume-state.enum';
import { completedVolumeBackupResults } from '../utils/volume-backup-job.util';
import {
	markVolumeDeleted,
	scheduleDeletionRetry,
} from '../utils/volume-deletion.util';
import { settleDiskSize } from '../utils/volume-size.util';
import { VolumeAttachmentService } from './volume-attachment.service';
import { VolumeBackupService } from './volume-backup.service';

const DELETE_FAILURE_REASON = 'Failed to delete machine-local volume';
const RESIZE_FAILURE_REASON = 'Failed to resize persistent volume';
const RESTORE_FAILURE_REASON = 'Failed to restore persistent volume';
const RESTORE_MISSING_PAYLOAD_REASON =
	'Completed volume restore is missing its payload';

@JobProjector()
@Injectable()
export class VolumeJobProjector implements JobTypeProjector {
	readonly projections: ReadonlyMap<JobType, JobProjection> = new Map<
		JobType,
		JobProjection
	>([
		[JobType.BACKUP_VOLUMES, (job) => this.projectBackup(job)],
		[JobType.BACKUP_DETACHED_VOLUME, (job) => this.projectDetachedBackup(job)],
		[JobType.DELETE_VOLUME, (job) => this.projectDelete(job)],
		[JobType.RESIZE_VOLUME, (job) => this.projectResize(job)],
		[JobType.RESTORE_VOLUME, (job) => this.projectRestore(job)],
	]);

	private readonly logger = new Logger(VolumeJobProjector.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly volumeBackupService: VolumeBackupService,
		private readonly volumeAttachments: VolumeAttachmentService,
		private readonly jobService: JobService
	) {}

	private async findVolume(job: Job): Promise<Volume | null> {
		const volume = await this.entityManager.findOne(Volume, {
			id: job.resourceId,
		});
		if (!volume) {
			this.logger.warn(
				`Volume ${job.resourceId} no longer exists for ${job.type} job ${job.id}`
			);
		}
		return volume;
	}

	async projectBackup(job: Job): Promise<void> {
		const payload = job.payload?.backupVolumes;
		if (!payload) {
			throw new Error(`${job.type} job ${job.id} has no payload`);
		}
		await this.volumeBackupService.applyJobCompletion(
			job,
			payload.volumeBackups,
			completedVolumeBackupResults(job, 'backupVolumes')
		);
	}

	async projectDetachedBackup(job: Job): Promise<void> {
		const payload = job.payload?.backupDetachedVolume;
		if (!payload) {
			throw new Error(`${job.type} job ${job.id} has no payload`);
		}
		const { volumeBackup } = payload;
		await this.entityManager.transactional(async (manager) => {
			await this.volumeBackupService.applyJobCompletion(
				job,
				[volumeBackup],
				completedVolumeBackupResults(job, 'backupDetachedVolume')
			);
			await this.volumeAttachments.releaseCustody(
				manager,
				job.resourceId,
				volumeBackup.fencingToken
			);
		});
	}

	async projectDelete(job: Job): Promise<void> {
		const volume = await this.findVolume(job);
		if (!volume) return;
		if (
			volume.state !== VolumeState.DELETING ||
			volume.homeMachineId !== job.machineId
		) {
			await this.projectStaleCopyDeletion(job);
			return;
		}
		if (job.status === JobStatus.FAILED) {
			scheduleDeletionRetry(
				volume,
				job.errorMessage ?? DELETE_FAILURE_REASON,
				await databaseNow(this.entityManager)
			);
			await this.entityManager.flush();
			return;
		}
		markVolumeDeleted(volume);
		await this.entityManager.flush();
	}

	private async projectStaleCopyDeletion(job: Job): Promise<void> {
		const { resourceId: volumeId, machineId, createdAt, errorMessage } = job;
		if (job.status === JobStatus.FAILED) {
			this.logger.warn(
				`Could not delete the stale copy of volume ${volumeId} on machine ${machineId}; it is tried again: ${errorMessage ?? DELETE_FAILURE_REASON}`
			);
			return;
		}
		await this.entityManager.nativeDelete(StaleVolumeCopy, {
			volumeId,
			machineId,
			abandonedAt: { $lte: createdAt },
		});
	}

	projectResize(job: Job): Promise<void> {
		return this.entityManager.transactional((manager) =>
			this.settleResize(manager, job)
		);
	}

	private async settleResize(manager: EntityManager, job: Job): Promise<void> {
		const volume = await this.findVolume(job);
		if (!volume) return;
		const requestedSize = job.payload?.resizeVolume?.targetSizeGiB;
		if (requestedSize === undefined || requestedSize !== volume.targetSizeGiB) {
			this.logger.warn(`Ignoring stale resize result for volume ${volume.id}`);
			return;
		}
		volume.state = VolumeState.READY;
		volume.targetSizeGiB = undefined;
		if (job.status === JobStatus.COMPLETED) {
			settleDiskSize(volume, requestedSize);
			volume.errorReason = undefined;
		} else {
			volume.errorReason = job.errorMessage ?? RESIZE_FAILURE_REASON;
		}
		await manager.flush();
		if (volume.fencingToken) {
			await this.volumeAttachments.releaseCustody(
				manager,
				volume.id,
				volume.fencingToken
			);
		}
	}

	async projectRestore(job: Job): Promise<void> {
		const volume = await this.findVolume(job);
		if (!volume) return;
		if (
			volume.state !== VolumeState.RESTORING ||
			volume.homeMachineId !== job.machineId
		) {
			this.logger.warn(`Ignoring stale restore result for volume ${volume.id}`);
			return;
		}

		if (job.status === JobStatus.FAILED) {
			if (await this.retryRestoreAwaitingCapacity(job, volume)) return;
			await this.failRestore(
				volume,
				job.errorMessage ?? RESTORE_FAILURE_REASON
			);
			return;
		}
		const payload = job.payload?.restoreVolume;
		if (!payload) {
			await this.failRestore(volume, RESTORE_MISSING_PAYLOAD_REASON);
			return;
		}
		if (
			payload.backup.manifest.artifactId !== volume.backupArtifactId ||
			payload.backupGeneration !== volume.backupGeneration
		) {
			this.logger.warn(
				`Ignoring restore result with stale backup identity for volume ${volume.id}`
			);
			return;
		}
		volume.generation = payload.backupGeneration;
		volume.state = VolumeState.READY;
		volume.errorReason = undefined;
		await this.entityManager.flush();
	}

	private async retryRestoreAwaitingCapacity(
		job: Job,
		volume: Volume
	): Promise<boolean> {
		const errorCode = job.executionResult?.errorCode;
		if (
			!job.payload ||
			errorCode === undefined ||
			!VOLUME_RESTORE_CAPACITY_RETRY.ERROR_CODES.has(errorCode) ||
			job.attempt >= job.maxAttempts
		) {
			return false;
		}
		const payload = job.payload;
		const retry = await this.entityManager.transactional(async (manager) => {
			const now = await databaseNow(manager);
			const retryJob = await this.jobService.createJob(
				manager,
				JobType.RESTORE_VOLUME,
				job.machineId,
				ResourceType.VOLUME,
				volume.id,
				payload
			);
			retryJob.attempt = job.attempt;
			retryJob.availableAt = addMilliseconds(
				now,
				VOLUME_RESTORE_CAPACITY_RETRY.DELAY_MILLISECONDS * job.attempt
			);
			return retryJob;
		});
		this.logger.warn(
			`Machine ${job.machineId} lacked capacity to restore volume ${volume.id}; retrying as job ${retry.id} after ${retry.availableAt.toISOString()}`
		);
		return true;
	}

	private async failRestore(volume: Volume, reason: string): Promise<void> {
		volume.state = VolumeState.RESTORE_FAILED;
		volume.errorReason = reason;
		await this.entityManager.flush();
	}
}
