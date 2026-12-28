/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { CreateRequestContext } from '@mikro-orm/decorators/legacy';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { InjectRedis } from '@nestjs-modules/ioredis';
import { MILLISECONDS_PER_HOUR } from '@snapflow/schemas/common/constants/time.constants';
import { Redis } from 'ioredis';
import { TrackJobExecution } from '../../../common/decorators/track-job-execution.decorator';
import {
	assertNoneRejected,
	settleSequentially,
} from '../../../common/utils/concurrency/sequential-async.util';
import { TrackedJobs } from '../../../common/utils/concurrency/tracked-jobs.util';
import { errorMessage } from '../../../common/utils/error/error.util';
import { addMilliseconds } from '../../../common/utils/time.util';
import { RedisLockProvider } from '../../../infra/redis/providers/redis-lock.provider';
import { JobErrorCode } from '../../../machine-job/enums/job-error-code.enum';
import { JobType } from '../../../machine-job/enums/job-type.enum';
import { ResourceType } from '../../../machine-job/enums/resource-type.enum';
import { UNSETTLED_JOB_PROJECTIONS } from '../../../machine-job/queries/job-liveness.query';
import { RegistryService } from '../../../registry/services/registry.service';
import { RegistryImageCleanupService } from '../../../registry/services/registry-image-cleanup.service';
import { BackupState } from '../../../volume/enums/backup-state.enum';
import { WORKLOAD_WORKER_LIMITS } from '../../constants/workload.constants';
import {
	BACKUP_POLICY,
	BACKUP_STALE_ERROR_MESSAGE,
	BACKUP_STALE_TIMEOUT_MS,
	BackupJobName,
	RETRYABLE_BACKUP_ERROR_CODES,
	WORKLOAD_BACKUP_LOCK_TTL_SECONDS,
	workloadBackupLockKey,
} from '../../constants/workload-backup.constants';
import { Workload } from '../../entities/workload.entity';
import { WorkloadDesiredState } from '../../enums/workload-desired-state.enum';
import { WorkloadState } from '../../enums/workload-state.enum';
import {
	DESTROYED_BACKUP_REPOSITORY_CANDIDATES_SQL,
	RETRYABLE_BACKUP_CANDIDATES_SQL,
	STALE_BACKUP_CANDIDATES_SQL,
} from '../../queries/workload-backup-candidates.query';
import { WorkloadBackupStateService } from '../../services/backup/workload-backup-state.service';
import { backupRepository } from '../../utils/backup-repository.util';
import { pageAfterCursor } from '../../utils/keyset-batch.util';

@Injectable()
export class BackupMaintenanceManager extends TrackedJobs {
	protected readonly logger = new Logger(BackupMaintenanceManager.name);

	constructor(
		private readonly entityManager: EntityManager,
		@InjectRedis() private readonly redis: Redis,
		private readonly redisLockProvider: RedisLockProvider,
		private readonly backupState: WorkloadBackupStateService,
		private readonly registries: RegistryService,
		private readonly registryImages: RegistryImageCleanupService
	) {
		super();
	}

	get em(): EntityManager {
		return this.entityManager;
	}

	@CreateRequestContext()
	async checkStaleInProgressBackups(): Promise<void> {
		await this.markStaleBackupsErrored();
	}

	@TrackJobExecution()
	@CreateRequestContext()
	async retryErroredBackups(): Promise<void> {
		const { retryIntervalHours } = BACKUP_POLICY;
		await this.resetRetryableBackups(
			addMilliseconds(new Date(), -retryIntervalHours * MILLISECONDS_PER_HOUR)
		);
	}

	private async markStaleBackupsErrored(): Promise<void> {
		const timeoutCutoff = addMilliseconds(new Date(), -BACKUP_STALE_TIMEOUT_MS);
		const staleFilter = {
			backupState: BackupState.IN_PROGRESS,
			desiredState: { $ne: WorkloadDesiredState.DESTROYED },
			updatedAt: { $lt: timeoutCutoff },
		};
		const staleWorkloads = await this.entityManager.execute<
			Pick<Workload, 'id'>[]
		>(STALE_BACKUP_CANDIDATES_SQL, [
			BackupState.IN_PROGRESS,
			WorkloadDesiredState.DESTROYED,
			timeoutCutoff,
			ResourceType.WORKLOAD,
			JobType.CREATE_WORKLOAD_BACKUP,
			UNSETTLED_JOB_PROJECTIONS,
			WORKLOAD_WORKER_LIMITS.lifecycleBatchSize,
		]);
		if (staleWorkloads.length === 0) return;

		const affected = await this.entityManager.nativeUpdate(
			Workload,
			{ id: { $in: staleWorkloads.map(({ id }) => id) }, ...staleFilter },
			{
				backupState: BackupState.ERROR,
				backupErrorReason: BACKUP_STALE_ERROR_MESSAGE,
				backupErrorCode: JobErrorCode.DEADLINE_EXCEEDED,
				updatedAt: new Date(),
			}
		);
		this.logger.warn(
			`Marked ${affected} stale in-progress backups as errored: ${BACKUP_STALE_ERROR_MESSAGE}`
		);
	}

	@TrackJobExecution()
	@CreateRequestContext()
	async deleteDestroyedBackupRepositories(): Promise<void> {
		await this.deleteDestroyedRepositoryPage();
	}

	private async deleteDestroyedRepositoryPage(): Promise<void> {
		const { destroyedBackupRepositoryBatchSize } = WORKLOAD_WORKER_LIMITS;
		const rows = await pageAfterCursor(
			this.redis,
			BackupJobName.DELETE_DESTROYED_REPOSITORIES,
			destroyedBackupRepositoryBatchSize,
			(after) =>
				this.entityManager.execute<
					(Pick<Workload, 'id'> & { backupRegistryId: string })[]
				>(DESTROYED_BACKUP_REPOSITORY_CANDIDATES_SQL, [
					WorkloadState.DESTROYED,
					after,
					after,
					ResourceType.WORKLOAD,
					JobType.CREATE_WORKLOAD_BACKUP,
					UNSETTLED_JOB_PROJECTIONS,
					destroyedBackupRepositoryBatchSize,
				])
		);
		const results = await settleSequentially(rows, async (row) => {
			try {
				await this.deleteDestroyedRepository(row);
			} catch (error) {
				this.logger.warn(
					`Could not delete the backup repository of destroyed workload ${row.id}; retrying on the next sweep: ${errorMessage(error)}`
				);
				throw error;
			}
		});
		assertNoneRejected(
			results,
			'Deleting the backup repositories of destroyed sandboxes failed'
		);
	}

	private async deleteDestroyedRepository({
		id,
		backupRegistryId,
	}: Pick<Workload, 'id'> & { backupRegistryId: string }): Promise<void> {
		const registry = await this.registries.findOne(backupRegistryId);
		if (registry) {
			await this.registryImages.deleteRepository(
				backupRepository(registry, id),
				registry
			);
		} else {
			this.logger.warn(
				`Backup registry ${backupRegistryId} of destroyed workload ${id} no longer exists; dropping the reference`
			);
		}
		await this.entityManager.nativeUpdate(
			Workload,
			{ id, state: WorkloadState.DESTROYED, backupRegistryId },
			{ backupRegistryId: null, backupSnapshot: null }
		);
	}

	private async resetRetryableBackups(cutoff: Date): Promise<void> {
		const { backupRetryBatchSize } = WORKLOAD_WORKER_LIMITS;
		const rows = await pageAfterCursor(
			this.redis,
			BackupJobName.RETRY_ERRORED,
			backupRetryBatchSize,
			(after) =>
				this.entityManager.execute<Pick<Workload, 'id'>[]>(
					RETRYABLE_BACKUP_CANDIDATES_SQL,
					[
						BackupState.ERROR,
						WorkloadDesiredState.DESTROYED,
						cutoff,
						RETRYABLE_BACKUP_ERROR_CODES,
						after,
						after,
						backupRetryBatchSize,
					]
				)
		);
		const results = await settleSequentially(rows, ({ id }) =>
			this.redisLockProvider.runExclusive(
				workloadBackupLockKey(id),
				WORKLOAD_BACKUP_LOCK_TTL_SECONDS,
				() => this.resetIfStillErrored(id)
			)
		);

		results.forEach((result, index) => {
			if (result.status === 'rejected') {
				this.logger.error(
					`Failed to reset backup state for workload ${rows[index].id}:`,
					result.reason
				);
			}
		});
		assertNoneRejected(results, 'Resetting failed backups failed');
	}

	private async resetIfStillErrored(workloadId: string): Promise<void> {
		const workload = await this.entityManager.findOneOrFail(
			Workload,
			{ id: workloadId },
			{ refresh: true }
		);
		if (workload.backupState !== BackupState.ERROR) {
			return;
		}

		this.logger.log(
			`Retrying backup for workload ${workload.id} (error: ${workload.backupErrorReason})`
		);
		await this.backupState.update(workload.id, BackupState.NONE);
	}
}
