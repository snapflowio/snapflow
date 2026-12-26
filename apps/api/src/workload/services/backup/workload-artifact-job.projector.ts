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
import { minBigInt } from '../../../common/utils/fixed-point.util';
import { Machine } from '../../../machine/entities/machine.entity';
import { JobProjector } from '../../../machine-job/decorators/job-projector.decorator';
import { Job } from '../../../machine-job/entities/job.entity';
import { JobErrorCode } from '../../../machine-job/enums/job-error-code.enum';
import { JobStatus } from '../../../machine-job/enums/job-status.enum';
import { JobType } from '../../../machine-job/enums/job-type.enum';
import type {
	JobProjection,
	JobTypeProjector,
} from '../../../machine-job/types/job-projection.types';
import { BYTES_PER_GIBIBYTE } from '../../../marketplace/constants/pricing.constants';
import { RegistryService } from '../../../registry/services/registry.service';
import { RegistryImageService } from '../../../registry/services/registry-image.service';
import { SNAPSHOT_CAPTURE } from '../../../snapshot/constants/snapshot-capture.constants';
import { Snapshot } from '../../../snapshot/entities/snapshot.entity';
import { SnapshotState } from '../../../snapshot/enums/snapshot-state.enum';
import { SnapshotRepository } from '../../../snapshot/repositories/snapshot.repository';
import { capturedSnapshotCompletion } from '../../../snapshot/utils/captured-snapshot.util';
import { BackupState } from '../../../volume/enums/backup-state.enum';
import { VolumeBackupService } from '../../../volume/services/volume-backup.service';
import { completedVolumeBackupResults } from '../../../volume/utils/volume-backup-job.util';
import {
	BACKUP_FAILED_ERROR_MESSAGE,
	BACKUP_NOT_STORED_ERROR_MESSAGE,
} from '../../constants/workload-backup.constants';
import { Workload } from '../../entities/workload.entity';
import { WorkloadPlacement } from '../../entities/workload-placement.entity';
import { WorkloadDesiredState } from '../../enums/workload-desired-state.enum';
import { WorkloadState } from '../../enums/workload-state.enum';
import { WorkloadRepository } from '../../repositories/workload.repository';
import { isRecoverableJobFailure } from '../../utils/recoverable-job-failure.util';

function capturedSnapshotOutcome(
	job: Job,
	snapshot: Pick<Snapshot, 'ref' | 'disk'>
): Partial<Snapshot> {
	if (job.status === JobStatus.COMPLETED) {
		const result = job.resultMetadata?.snapshotWorkload;
		if (result && result.ref === snapshot.ref) {
			return capturedSnapshotCompletion(result, snapshot);
		}
	}
	return {
		state: SnapshotState.ERROR,
		errorReason: job.errorMessage || SNAPSHOT_CAPTURE.UNKNOWN_FAILURE_REASON,
	};
}

function maximumBackupBytes(workload: Pick<Workload, 'disk' | 'mem'>): bigint {
	return BigInt(workload.disk + workload.mem) * BYTES_PER_GIBIBYTE;
}

function billedBackupSize(
	storedBytes: number,
	workload: Pick<Workload, 'disk' | 'mem'>
): Pick<Workload, 'backupSizeBytes'> {
	return {
		backupSizeBytes: minBigInt(
			BigInt(storedBytes),
			maximumBackupBytes(workload)
		).toString(),
	};
}

@JobProjector()
@Injectable()
export class WorkloadArtifactJobProjector implements JobTypeProjector {
	readonly projections: ReadonlyMap<JobType, JobProjection> = new Map<
		JobType,
		JobProjection
	>([
		[JobType.CREATE_WORKLOAD_BACKUP, (job) => this.projectBackup(job)],
		[JobType.SNAPSHOT_WORKLOAD, (job) => this.projectWorkloadSnapshot(job)],
	]);

	private readonly logger = new Logger(WorkloadArtifactJobProjector.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly workloadRepository: WorkloadRepository,
		private readonly snapshotRepository: SnapshotRepository,
		private readonly volumeBackupService: VolumeBackupService,
		private readonly registries: RegistryService,
		private readonly registryImages: RegistryImageService
	) {}

	private async findWorkload(job: Job): Promise<Workload | null> {
		const workload = await this.entityManager.findOne(Workload, {
			id: job.resourceId,
		});
		if (!workload) {
			this.logger.warn(
				`Workload ${job.resourceId} not found for ${job.type} job ${job.id}`
			);
		}
		return workload;
	}

	async projectBackup(job: Job): Promise<void> {
		const payload = job.payload?.createWorkloadBackup;
		if (!payload) return;
		await this.volumeBackupService.applyJobCompletion(
			job,
			payload.volumeBackups,
			completedVolumeBackupResults(job, 'createWorkloadBackup')
		);
		const workload = await this.findWorkload(job);
		if (!workload) return;
		const jobSnapshot = payload.snapshot;
		if (!jobSnapshot) {
			throw new Error(`${job.type} job ${job.id} has no snapshot payload`);
		}

		if (jobSnapshot !== workload.backupSnapshot) {
			this.logger.warn(
				`Ignoring stale backup ${job.status} for workload ${workload.id}: job snapshot ${jobSnapshot} does not match ${workload.backupSnapshot}`
			);
			return;
		}

		if (job.status !== JobStatus.COMPLETED) {
			await this.applyBackupFailure(job, workload);
			return;
		}
		if (workload.backupState === BackupState.COMPLETED) {
			return;
		}
		const storedBytes = await this.storedBackupBytes(workload, jobSnapshot);
		if (storedBytes === null) {
			this.logger.error(
				`${job.type} job ${job.id} completed for workload ${workload.id}, but ${jobSnapshot} is not in its registry`
			);
			await this.apply(workload, {
				...Workload.getBackupStateUpdate(
					BackupState.ERROR,
					undefined,
					undefined,
					BACKUP_NOT_STORED_ERROR_MESSAGE,
					false
				),
				backupErrorCode: JobErrorCode.IMAGE_UNAVAILABLE,
			});
			return;
		}
		await this.apply(workload, {
			...Workload.getBackupStateUpdate(BackupState.COMPLETED),
			...billedBackupSize(storedBytes, workload),
		});
	}

	private async storedBackupBytes(
		workload: Pick<Workload, 'backupRegistryId'>,
		snapshot: string
	): Promise<number | null> {
		const registry = workload.backupRegistryId
			? await this.registries.findOne(workload.backupRegistryId)
			: null;
		return registry && this.registryImages.storedBytes(snapshot, registry);
	}

	private async applyBackupFailure(
		job: Job,
		workload: Workload
	): Promise<void> {
		this.logger.error(
			`${job.type} job ${job.id} failed for workload ${workload.id}: ${job.errorMessage}`
		);
		const recoverable = isRecoverableJobFailure(job);
		const errorCode = job.executionResult?.errorCode ?? JobErrorCode.UNKNOWN;
		const errorReason =
			errorCode === JobErrorCode.GUEST_STORAGE_EXHAUSTED
				? job.errorMessage
				: BACKUP_FAILED_ERROR_MESSAGE;
		const isArchiveFlow =
			workload.desiredState === WorkloadDesiredState.ARCHIVED;
		const isOnDrainingMachine =
			(await this.isCurrentAssignment(job)) &&
			(await this.machineIsDraining(workload));
		const updateData: Partial<Workload> = Workload.getBackupStateUpdate(
			BackupState.ERROR,
			undefined,
			undefined,
			errorReason,
			recoverable && (isArchiveFlow || isOnDrainingMachine)
		);
		updateData.backupErrorCode = errorCode;
		if (
			isOnDrainingMachine &&
			recoverable &&
			workload.state !== WorkloadState.ERROR
		) {
			updateData.state = WorkloadState.ERROR;
			updateData.errorReason = errorReason;
		}
		await this.apply(workload, updateData);
	}

	async projectWorkloadSnapshot(job: Job): Promise<void> {
		await this.settleCapturedSnapshot(job);
		const workload = await this.findWorkload(job);
		if (!workload) return;
		if (workload.state !== WorkloadState.SNAPSHOTTING) {
			this.logger.warn(
				`Ignoring ${job.type} job ${job.id}: workload ${workload.id} is ${workload.state}`
			);
			return;
		}
		if (!(await this.isCurrentAssignment(job))) {
			this.logger.warn(
				`Ignoring ${job.type} job ${job.id}: assignment ${job.assignmentGeneration} of workload ${workload.id} is no longer active`
			);
			return;
		}
		const restingState = workload.restingState();
		if (!restingState) {
			this.logger.error(
				`Workload ${workload.id} has unexpected desired state ${workload.desiredState} for ${job.type} job ${job.id}`
			);
			return;
		}
		await this.apply(workload, { state: restingState });
	}

	private async settleCapturedSnapshot(job: Job): Promise<void> {
		const payload = job.payload?.snapshotWorkload;
		if (!payload) {
			throw new Error(`${job.type} job ${job.id} has no payload`);
		}
		const { reference } = payload;
		const snapshot = await this.entityManager.findOne(Snapshot, {
			ref: reference,
			state: SnapshotState.CAPTURING,
		});
		if (!snapshot) {
			this.logger.warn(
				`${job.type} job ${job.id} has no capturing snapshot for ${reference}`
			);
			return;
		}
		await this.snapshotRepository.update(snapshot.id, {
			updateData: capturedSnapshotOutcome(job, snapshot),
			from: [SnapshotState.CAPTURING],
		});
	}

	private async isCurrentAssignment(job: Job): Promise<boolean> {
		const placement = await this.entityManager.findOne(WorkloadPlacement, {
			workloadId: job.resourceId,
			releasedAt: null,
		});
		return (
			placement?.machineId === job.machineId &&
			placement.assignmentGeneration === job.assignmentGeneration
		);
	}

	private async machineIsDraining(workload: Workload): Promise<boolean> {
		if (!workload.machineId) return false;
		const machine = await this.entityManager.findOne(
			Machine,
			{ id: workload.machineId },
			{ fields: ['draining'] }
		);
		return machine?.draining === true;
	}

	private async apply(
		workload: Workload,
		updateData: Partial<Workload>
	): Promise<Workload> {
		return this.workloadRepository.update(workload.id, {
			updateData,
			entity: workload,
		});
	}
}
