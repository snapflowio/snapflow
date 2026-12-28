/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { QueryOrder, TransactionPropagation } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { isRetryableWorkerError } from '../../../common/utils/error/classify-exception.util';
import { RedisLockProvider } from '../../../infra/redis/providers/redis-lock.provider';
import { MachineService } from '../../../machine/services/machine.service';
import { Job } from '../../../machine-job/entities/job.entity';
import { JobStatus } from '../../../machine-job/enums/job-status.enum';
import {
	BACKUP_JOB_TYPES,
	JobType,
} from '../../../machine-job/enums/job-type.enum';
import { ResourceType } from '../../../machine-job/enums/resource-type.enum';
import { JobConflictException } from '../../../machine-job/exceptions/job-conflict.exception';
import { LIVE_JOB_FILTER } from '../../../machine-job/queries/job-liveness.query';
import { MachineJobDispatchService } from '../../../machine-job/services/machine-job-dispatch.service';
import { RegistryService } from '../../../registry/services/registry.service';
import { BackupState } from '../../../volume/enums/backup-state.enum';
import { VolumeBackupService } from '../../../volume/services/volume-backup.service';
import {
	concurrentBackupLimit,
	MACHINE_BACKUP_LOCK_TTL_SECONDS,
	MACHINE_BACKUP_LOCK_WAIT_MILLISECONDS,
	machineBackupLockKey,
} from '../../constants/workload-backup.constants';
import { Workload } from '../../entities/workload.entity';
import { WorkloadArtifactJobProjector } from './workload-artifact-job.projector';
import { WorkloadBackupStateService } from './workload-backup-state.service';

type LiveBackupJob = Pick<Job, 'type' | 'machineId' | 'status' | 'payload'>;

function delaysBackupOn(
	machineId: string,
	job: Omit<LiveBackupJob, 'payload'>
): boolean {
	return (
		job.type === JobType.BACKUP_VOLUMES ||
		(job.machineId === machineId && job.status !== JobStatus.PENDING)
	);
}

@Injectable()
export class WorkloadBackupExecutionService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly machineService: MachineService,
		private readonly machineJobDispatch: MachineJobDispatchService,
		private readonly volumeBackupService: VolumeBackupService,
		private readonly registries: RegistryService,
		private readonly redisLockProvider: RedisLockProvider,
		private readonly workloadArtifactJobProjector: WorkloadArtifactJobProjector,
		private readonly backupState: WorkloadBackupStateService
	) {}

	async advance(
		workload: Workload,
		handledStates: ReadonlySet<BackupState>
	): Promise<void> {
		if (!handledStates.has(workload.backupState)) return;
		switch (workload.backupState) {
			case BackupState.PENDING:
				await this.dispatchPendingBackup(workload);
				break;
			case BackupState.IN_PROGRESS:
				await this.checkBackupProgress(workload);
				break;
		}
	}

	private async dispatchPendingBackup(workload: Workload): Promise<void> {
		const { machineId, backupRegistryId, backupSnapshot } = workload;
		if (!machineId) {
			throw new Error(`Workload ${workload.id} has no assigned machine`);
		}
		if (!backupRegistryId || !backupSnapshot) {
			throw new Error(`Workload ${workload.id} has incomplete backup metadata`);
		}
		const liveJobs = await this.liveBackupJobs(workload.id);
		if (
			liveJobs.some(
				({ payload }) =>
					payload?.createWorkloadBackup?.snapshot === backupSnapshot
			)
		) {
			await this.backupState.markInProgressIfPending(
				workload.id,
				backupSnapshot
			);
			return;
		}
		if (liveJobs.some((job) => delaysBackupOn(machineId, job))) return;
		const lease = await this.redisLockProvider.acquireWithin(
			machineBackupLockKey(machineId),
			MACHINE_BACKUP_LOCK_TTL_SECONDS,
			MACHINE_BACKUP_LOCK_WAIT_MILLISECONDS
		);
		if (!lease) return;
		await this.redisLockProvider.holding(lease, async () => {
			try {
				const machine = await this.machineService.findOneOrFail(machineId);
				const backupsInProgress = await this.entityManager.count(Workload, {
					machineId,
					backupState: BackupState.IN_PROGRESS,
				});
				if (backupsInProgress >= concurrentBackupLimit(machine.cpu)) {
					return;
				}

				const registry = await this.registries.findOne(backupRegistryId);
				if (!registry) {
					throw new Error('Registry not found');
				}

				await this.entityManager.transactional(
					async () => {
						const volumeBackups =
							await this.volumeBackupService.prepareForWorkload(
								workload.id,
								machine.id,
								workload.organizationId,
								workload.volumes.map((volume) => volume.volumeId)
							);
						await this.machineJobDispatch.createWorkloadBackup(
							machine,
							workload,
							backupSnapshot,
							registry,
							volumeBackups
						);
					},
					{ propagation: TransactionPropagation.REQUIRED }
				);

				await this.backupState.markInProgressIfPending(
					workload.id,
					backupSnapshot
				);
			} catch (error) {
				if (error instanceof JobConflictException) return;
				if (isRetryableWorkerError(error)) throw error;
				await this.backupState.recordFailure(workload, error);
				throw error;
			}
		});
	}

	private liveBackupJobs(workloadId: string): Promise<LiveBackupJob[]> {
		return this.entityManager.find(
			Job,
			{
				resourceType: ResourceType.WORKLOAD,
				resourceId: workloadId,
				type: { $in: [...BACKUP_JOB_TYPES] },
				...LIVE_JOB_FILTER,
			},
			{
				fields: ['type', 'machineId', 'status', 'payload'],
				disableIdentityMap: true,
			}
		);
	}

	private async checkBackupProgress(workload: Workload): Promise<void> {
		try {
			await this.reconcileBackupFromJob(workload);
		} catch (error) {
			if (isRetryableWorkerError(error)) throw error;
			await this.backupState.recordFailure(workload, error);
			throw error;
		}
	}

	private async reconcileBackupFromJob(workload: Workload): Promise<void> {
		const job = await this.entityManager.findOne(
			Job,
			{
				resourceType: ResourceType.WORKLOAD,
				resourceId: workload.id,
				type: JobType.CREATE_WORKLOAD_BACKUP,
			},
			{ orderBy: { createdAt: QueryOrder.DESC } }
		);

		if (
			job?.status === JobStatus.COMPLETED ||
			job?.status === JobStatus.FAILED
		) {
			await this.workloadArtifactJobProjector.projectBackup(job);
		}
	}
}
