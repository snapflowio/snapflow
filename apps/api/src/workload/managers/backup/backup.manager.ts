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
import { Redis } from 'ioredis';
import {
	assertNoneRejected,
	settleSequentially,
} from '../../../common/utils/concurrency/sequential-async.util';
import { RedisLockProvider } from '../../../infra/redis/providers/redis-lock.provider';
import { incrementInSlidingWindow } from '../../../infra/redis/utils/redis-window-counter.util';
import { MachineState } from '../../../machine/enums/machine-state.enum';
import { BackupState } from '../../../volume/enums/backup-state.enum';
import { WORKLOAD_WORKER_LIMITS } from '../../constants/workload.constants';
import {
	BACKUP_MAX_WORKER_ERRORS,
	BACKUP_WORKER_ERROR_WINDOW_SECONDS,
	BackupJobName,
	WORKLOAD_BACKUP_LOCK_TTL_SECONDS,
	WORKLOAD_STOP_BACKUP_LOCK_TTL_SECONDS,
	workloadBackupLockKey,
} from '../../constants/workload-backup.constants';
import { Workload } from '../../entities/workload.entity';
import { WorkloadDesiredState } from '../../enums/workload-desired-state.enum';
import { WorkloadMode } from '../../enums/workload-mode.enum';
import { WorkloadOwnerKind } from '../../enums/workload-owner-kind.enum';
import { WorkloadState } from '../../enums/workload-state.enum';
import { WorkloadConflictException } from '../../exceptions/workload-conflict.exception';
import {
	ERRORED_DRAINING_BACKUP_CANDIDATES_SQL,
	IN_PROGRESS_BACKUP_CANDIDATES_SQL,
	PENDING_BACKUP_CANDIDATES_SQL,
	STOP_STATE_BACKUP_CANDIDATES_SQL,
} from '../../queries/workload-backup-candidates.query';
import { WorkloadBackupExecutionService } from '../../services/backup/workload-backup-execution.service';
import { WorkloadBackupRequestService } from '../../services/backup/workload-backup-request.service';
import { WorkloadBackupStateService } from '../../services/backup/workload-backup-state.service';
import { hydrateWorkloads } from '../../utils/hydrate-workloads.util';
import { pageAfterCursor } from '../../utils/keyset-batch.util';

const PENDING_ONLY: ReadonlySet<BackupState> = new Set([BackupState.PENDING]);
const IN_PROGRESS_ONLY: ReadonlySet<BackupState> = new Set([
	BackupState.IN_PROGRESS,
]);
const PENDING_OR_IN_PROGRESS: ReadonlySet<BackupState> = new Set([
	BackupState.PENDING,
	BackupState.IN_PROGRESS,
]);
const BACKUP_WORKER_STATES = [
	WorkloadState.ARCHIVING,
	WorkloadState.STARTED,
	WorkloadState.STOPPED,
];
const STOPPED_STATES = [WorkloadState.ARCHIVING, WorkloadState.STOPPED];
const ERRORED_DRAINING_CONTEXT = 'errored sandbox on draining machine';
const WORKLOAD_CONTEXT = 'sandbox';

type IdRow = { id: string };

@Injectable()
export class BackupManager {
	private readonly logger = new Logger(BackupManager.name);

	constructor(
		private readonly entityManager: EntityManager,
		@InjectRedis() private readonly redis: Redis,
		private readonly redisLockProvider: RedisLockProvider,
		private readonly backupRequests: WorkloadBackupRequestService,
		private readonly backupExecution: WorkloadBackupExecutionService,
		private readonly backupState: WorkloadBackupStateService
	) {}

	get em(): EntityManager {
		return this.entityManager;
	}

	@CreateRequestContext()
	async checkBackupStates(): Promise<void> {
		const rows = await this.entityManager.execute<IdRow[]>(
			PENDING_BACKUP_CANDIDATES_SQL,
			[
				BACKUP_WORKER_STATES,
				BackupState.PENDING,
				WorkloadDesiredState.DESTROYED,
				MachineState.READY,
				WorkloadState.ARCHIVING,
				WorkloadState.STOPPED,
				WorkloadState.STARTED,
				WORKLOAD_WORKER_LIMITS.backupPendingBatchSize,
			]
		);
		await this.advanceBackups(rows, PENDING_ONLY, WORKLOAD_CONTEXT);
	}

	@CreateRequestContext()
	async checkBackupStatesInProgress(): Promise<void> {
		const { backupInProgressBatchSize } = WORKLOAD_WORKER_LIMITS;
		const rows = await pageAfterCursor(
			this.redis,
			BackupJobName.CHECK_IN_PROGRESS,
			backupInProgressBatchSize,
			(after) =>
				this.entityManager.execute<IdRow[]>(IN_PROGRESS_BACKUP_CANDIDATES_SQL, [
					BACKUP_WORKER_STATES,
					BackupState.IN_PROGRESS,
					WorkloadDesiredState.DESTROYED,
					MachineState.READY,
					after,
					after,
					backupInProgressBatchSize,
				])
		);
		await this.advanceBackups(rows, IN_PROGRESS_ONLY, WORKLOAD_CONTEXT);
	}

	@CreateRequestContext()
	async checkBackupStatesForErroredDraining(): Promise<void> {
		const rows = await this.entityManager.execute<IdRow[]>(
			ERRORED_DRAINING_BACKUP_CANDIDATES_SQL,
			[
				WorkloadOwnerKind.SANDBOX,
				WorkloadState.ERROR,
				[...PENDING_OR_IN_PROGRESS],
				MachineState.READY,
				WORKLOAD_WORKER_LIMITS.erroredDrainingBackupBatchSize,
			]
		);
		await this.advanceBackups(
			rows,
			PENDING_OR_IN_PROGRESS,
			ERRORED_DRAINING_CONTEXT
		);
	}

	@CreateRequestContext()
	async syncStopStateCreateBackups(): Promise<void> {
		const rows = await this.entityManager.execute<IdRow[]>(
			STOP_STATE_BACKUP_CANDIDATES_SQL,
			[
				WorkloadOwnerKind.SANDBOX,
				STOPPED_STATES,
				WorkloadMode.STANDARD,
				BackupState.NONE,
				WorkloadDesiredState.DESTROYED,
				MachineState.READY,
				WORKLOAD_WORKER_LIMITS.stopStateBackupBatchSize,
			]
		);
		const sandboxes = await hydrateWorkloads(this.entityManager, rows);
		const results = await settleSequentially(sandboxes, (workload) =>
			this.redisLockProvider.runExclusive(
				workloadBackupLockKey(workload.id),
				WORKLOAD_STOP_BACKUP_LOCK_TTL_SECONDS,
				() => this.queueStopBackup(workload)
			)
		);
		assertNoneRejected(
			results,
			'Queuing the backups of stopped sandboxes failed'
		);
	}

	private async queueStopBackup(workload: Workload): Promise<void> {
		try {
			await this.backupRequests.setBackupPending(workload);
		} catch (error) {
			if (this.skipConcurrentChange(error, WORKLOAD_CONTEXT, workload.id)) {
				return;
			}
			this.logger.error(
				`Error processing backup for workload ${workload.id}:`,
				error
			);
			throw error;
		}
	}

	private skipConcurrentChange(
		error: unknown,
		context: string,
		workloadId: string
	): boolean {
		if (!(error instanceof WorkloadConflictException)) return false;
		this.logger.warn(
			`Skipped the backup step for ${context} ${workloadId} because another request changed it; the next tick retries`
		);
		return true;
	}

	private async advanceBackups(
		rows: readonly IdRow[],
		handledStates: ReadonlySet<BackupState>,
		context: string
	): Promise<void> {
		const results = await settleSequentially(rows, ({ id }) =>
			this.redisLockProvider.runExclusive(
				workloadBackupLockKey(id),
				WORKLOAD_BACKUP_LOCK_TTL_SECONDS,
				() => this.advanceBackup(id, handledStates, context)
			)
		);
		assertNoneRejected(results, `Advancing the backups of a ${context} failed`);
	}

	private async advanceBackup(
		workloadId: string,
		handledStates: ReadonlySet<BackupState>,
		context: string
	): Promise<void> {
		try {
			const workload = await this.entityManager.findOneOrFail(
				Workload,
				{ id: workloadId },
				{ refresh: true }
			);
			try {
				await this.backupExecution.advance(workload, handledStates);
			} catch (error) {
				if (this.skipConcurrentChange(error, context, workload.id)) return;
				await this.recordWorkerError(workload, error);
			}
		} catch (error) {
			this.logger.error(
				`Error processing backup for ${context} ${workloadId}:`,
				error
			);
			throw error;
		}
	}

	private async recordWorkerError(
		workload: Workload,
		error: unknown
	): Promise<void> {
		const counterKey = `${workloadBackupLockKey(workload.id)}-error-retry`;
		const errorCount = await incrementInSlidingWindow(
			this.redis,
			counterKey,
			BACKUP_WORKER_ERROR_WINDOW_SECONDS
		);
		if (errorCount <= BACKUP_MAX_WORKER_ERRORS) return;

		await this.backupState.recordFailure(workload, error);
		throw error;
	}
}
