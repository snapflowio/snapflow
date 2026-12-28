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
import { EventEmitter2 } from '@nestjs/event-emitter';
import { IsolatedEntityManagerContext } from '../../common/decorators/isolated-entity-manager-context.decorator';
import { OnAsyncEvent } from '../../common/decorators/on-async-event.decorator';
import { TrackJobExecution } from '../../common/decorators/track-job-execution.decorator';
import { TrackedJobs } from '../../common/utils/concurrency/tracked-jobs.util';
import { isRetryableWorkerError } from '../../common/utils/error/classify-exception.util';
import { sanitizeWorkerError } from '../../common/utils/error/sanitize-worker-error.util';
import { millisecondsBetween } from '../../common/utils/time.util';
import { RedisLockProvider } from '../../infra/redis/providers/redis-lock.provider';
import { JobConflictException } from '../../machine-job/exceptions/job-conflict.exception';
import { SYNC_INTERNAL_ERROR_REASON } from '../constants/errors-for-recovery.constants';
import { WorkloadEvents } from '../constants/workload-events.constants';
import { Workload } from '../entities/workload.entity';
import { WorkloadDesiredState } from '../enums/workload-desired-state.enum';
import { WorkloadState } from '../enums/workload-state.enum';
import { WorkloadArchivedEvent } from '../events/workload-archived.event';
import { WorkloadCreatedEvent } from '../events/workload-created.event';
import { WorkloadDestroyedEvent } from '../events/workload-destroyed.event';
import { WorkloadForkingSyncEvent } from '../events/workload-forking-sync.event';
import { WorkloadStartedEvent } from '../events/workload-started.event';
import { WorkloadStoppedEvent } from '../events/workload-stopped.event';
import { WorkloadAbuseHoldException } from '../exceptions/workload-abuse-hold.exception';
import { WorkloadConflictException } from '../exceptions/workload-conflict.exception';
import { WorkloadRepository } from '../repositories/workload.repository';
import { WorkloadCaptureWatchdogService } from '../services/backup/workload-capture-watchdog.service';
import { WorkloadLifecycleService } from '../services/lifecycle/workload-lifecycle.service';
import {
	getStateChangeLockKey,
	getStateSyncRequestKey,
} from '../utils/lock-key.util';
import {
	DONT_SYNC_AGAIN,
	SYNC_AGAIN,
	type SyncState,
} from './actions/workload.action';
import { WorkloadArchiveAction } from './actions/workload-archive.action';
import { WorkloadDestroyAction } from './actions/workload-destroy.action';
import { WorkloadStartAction } from './actions/workload-start.action';
import { WorkloadStopAction } from './actions/workload-stop.action';

const WORKLOAD_LOCK_TTL_SECONDS = 30;
const STATE_SYNC_BUDGET_MS = 10_000;

@Injectable()
export class WorkloadManager extends TrackedJobs {
	protected readonly logger = new Logger(WorkloadManager.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly workloadRepository: WorkloadRepository,
		private readonly redisLockProvider: RedisLockProvider,
		private readonly workloadStartAction: WorkloadStartAction,
		private readonly workloadStopAction: WorkloadStopAction,
		private readonly workloadDestroyAction: WorkloadDestroyAction,
		private readonly workloadArchiveAction: WorkloadArchiveAction,
		private readonly lifecycle: WorkloadLifecycleService,
		private readonly eventEmitter: EventEmitter2,
		private readonly captureWatchdog: WorkloadCaptureWatchdogService
	) {
		super();
	}

	async syncInstanceState(workloadId: string): Promise<void> {
		const requestKey = getStateSyncRequestKey(workloadId);
		await this.redisLockProvider.mark(requestKey, WORKLOAD_LOCK_TTL_SECONDS);
		for (;;) {
			const served = await this.redisLockProvider.runExclusive(
				getStateChangeLockKey(workloadId),
				WORKLOAD_LOCK_TTL_SECONDS,
				async () => {
					await this.redisLockProvider.clearMark(requestKey);
					await this.syncLocked(workloadId);
					return true;
				}
			);
			if (!served || !(await this.redisLockProvider.isMarked(requestKey))) {
				return;
			}
		}
	}

	private async syncLocked(workloadId: string): Promise<void> {
		const startedAt = new Date();
		const workload = await this.entityManager.findOneOrFail(
			Workload,
			{ id: workloadId },
			{ refresh: true }
		);
		while (millisecondsBetween(startedAt, new Date()) <= STATE_SYNC_BUDGET_MS) {
			if (!(await this.syncOnce(workload))) {
				break;
			}
		}
	}

	private async syncOnce(workload: Workload): Promise<boolean> {
		if (workload.isStateSynchronizationTerminal()) {
			return false;
		}

		if (String(workload.state) === String(workload.desiredState)) {
			this.logger.warn(
				`Workload ${workload.id} is already in the desired state ${workload.desiredState}, skipping sync`
			);
			return false;
		}

		if (workload.state === WorkloadState.FORKING) {
			await this.eventEmitter.emitAsync(
				WorkloadEvents.FORKING_SYNC,
				new WorkloadForkingSyncEvent(workload.id)
			);
			return false;
		}

		if (workload.state === WorkloadState.SNAPSHOTTING) {
			await this.captureWatchdog.failCaptureOnSilentMachine(workload);
			return false;
		}

		let syncState: SyncState;
		try {
			syncState = await this.runDesiredStateAction(workload);
		} catch (error) {
			await this.handleSyncError(workload, error);
			return false;
		}

		if (workload.machineId && workload.state !== WorkloadState.UNKNOWN) {
			return false;
		}

		return syncState === SYNC_AGAIN;
	}

	private async runDesiredStateAction(workload: Workload): Promise<SyncState> {
		switch (workload.desiredState) {
			case WorkloadDesiredState.STARTED:
				return this.workloadStartAction.run(workload);
			case WorkloadDesiredState.STOPPED:
				return this.workloadStopAction.run(workload);
			case WorkloadDesiredState.DESTROYED:
				return this.workloadDestroyAction.run(workload);
			case WorkloadDesiredState.ARCHIVED:
				return this.workloadArchiveAction.run(workload);
			case WorkloadDesiredState.PAUSED:
				return this.workloadStopAction.settlePause(workload);
		}
		return DONT_SYNC_AGAIN;
	}

	private async handleSyncError(
		workload: Workload,
		error: unknown
	): Promise<void> {
		if (error instanceof WorkloadConflictException) {
			this.logger.warn(
				`Workload ${workload.id} was modified by another operation during sync, skipping error transition`
			);
			return;
		}

		if (error instanceof WorkloadAbuseHoldException) {
			this.logger.warn(
				`Workload ${workload.id} is held for abuse review, cancelling its start`
			);
			await this.lifecycle.cancelHeldStart(workload);
			return;
		}

		if (error instanceof JobConflictException) {
			this.logger.debug(
				`Job already in progress for workload ${workload.id}, skipping`
			);
			return;
		}

		if (isRetryableWorkerError(error)) {
			this.logger.warn(
				`Transient error processing desired state for workload ${workload.id}, retrying on the next sync`,
				error
			);
			return;
		}

		this.logger.error(
			`Error processing desired state for workload ${workload.id}:`,
			error
		);

		try {
			await this.workloadRepository.updateWhere(workload.id, {
				updateData: {
					state: WorkloadState.ERROR,
					errorReason: sanitizeWorkerError(error, SYNC_INTERNAL_ERROR_REASON),
					recoverable: false,
				},
				whereCondition: {
					state: workload.state,
					specGeneration: workload.specGeneration,
				},
			});
		} catch (writeError) {
			if (!(writeError instanceof WorkloadConflictException)) throw writeError;
			this.logger.warn(
				`Workload ${workload.id} changed before its sync error was recorded, skipping error transition`
			);
		}
	}

	@OnAsyncEvent({
		event: WorkloadEvents.ARCHIVED,
	})
	@TrackJobExecution()
	@IsolatedEntityManagerContext()
	private async handleWorkloadArchivedEvent(event: WorkloadArchivedEvent) {
		await this.syncInstanceState(event.workload.id);
	}

	@OnAsyncEvent({
		event: WorkloadEvents.DESTROYED,
	})
	@TrackJobExecution()
	@IsolatedEntityManagerContext()
	private async handleWorkloadDestroyedEvent(event: WorkloadDestroyedEvent) {
		await this.syncInstanceState(event.workload.id);
	}

	@OnAsyncEvent({
		event: WorkloadEvents.STARTED,
	})
	@TrackJobExecution()
	@IsolatedEntityManagerContext()
	private async handleWorkloadStartedEvent(event: WorkloadStartedEvent) {
		await this.syncInstanceState(event.workload.id);
	}

	@OnAsyncEvent({
		event: WorkloadEvents.STOPPED,
	})
	@TrackJobExecution()
	@IsolatedEntityManagerContext()
	private async handleWorkloadStoppedEvent(event: WorkloadStoppedEvent) {
		await this.syncInstanceState(event.workload.id);
	}

	@OnAsyncEvent({
		event: WorkloadEvents.CREATED,
	})
	@TrackJobExecution()
	@IsolatedEntityManagerContext()
	private async handleWorkloadCreatedEvent(event: WorkloadCreatedEvent) {
		await this.syncInstanceState(event.workload.id);
	}
}
