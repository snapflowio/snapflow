/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { InjectRedis } from '@nestjs-modules/ioredis';
import { SECONDS_PER_MINUTE } from '@snapflow/schemas/common/constants/time.constants';
import Redis from 'ioredis';
import { errorMessage } from '../../../common/utils/error/error.util';
import { incrementInFixedWindow } from '../../../infra/redis/utils/redis-window-counter.util';
import { MACHINE_HEALTH_STALE_THRESHOLD_MS } from '../../../machine/constants/machine.constants';
import { MachineService } from '../../../machine/services/machine.service';
import { JobErrorCode } from '../../../machine-job/enums/job-error-code.enum';
import { BackupState } from '../../../volume/enums/backup-state.enum';
import {
	ARCHIVABLE_STATES,
	ARCHIVE_STRANDABLE_BACKUP_STATES,
} from '../../constants/workload-state-machine.constants';
import { Workload } from '../../entities/workload.entity';
import { WorkloadLifecycle } from '../../enums/workload-lifecycle.enum';
import { WorkloadState } from '../../enums/workload-state.enum';
import { backupHoldsStoppedDisk } from '../../queries/stopped-disk.query';
import { WorkloadRepository } from '../../repositories/workload.repository';
import { WorkloadBackupRequestService } from '../../services/backup/workload-backup-request.service';
import { WorkloadBackupStateService } from '../../services/backup/workload-backup-state.service';
import {
	DONT_SYNC_AGAIN,
	machineLost,
	machineSilent,
	SyncState,
	WorkloadAction,
} from './workload.action';

const ARCHIVE_BACKUP_RETRY_LIMIT = 3;
const ARCHIVE_BACKUP_RETRY_WINDOW_MINUTES = 12;
const ARCHIVE_BACKUP_RETRY_WINDOW_SECONDS =
	ARCHIVE_BACKUP_RETRY_WINDOW_MINUTES * SECONDS_PER_MINUTE;
const ARCHIVE_BACKUP_RETRIES_EXHAUSTED_REASON = `Failed to archive sandbox after ${ARCHIVE_BACKUP_RETRY_LIMIT} retries`;
const SILENT_MACHINE_BACKUP_FAILURE =
	'The machine of the sandbox is offline, so it could not back up the sandbox for archiving.';

function archiveBackupRetryKey(workloadId: string): string {
	return `archive-error-retry-${workloadId}`;
}

@Injectable()
export class WorkloadArchiveAction extends WorkloadAction {
	constructor(
		protected readonly machineService: MachineService,
		protected readonly workloadRepository: WorkloadRepository,
		@InjectRedis() private readonly redis: Redis,
		private readonly backupRequests: WorkloadBackupRequestService,
		private readonly backupState: WorkloadBackupStateService,
		private readonly entityManager: EntityManager
	) {
		super(machineService, workloadRepository);
	}

	async run(workload: Workload): Promise<SyncState> {
		if (!ARCHIVABLE_STATES.includes(workload.state)) {
			return DONT_SYNC_AGAIN;
		}

		if (workload.backupState === BackupState.ERROR) {
			await this.retryBackup(workload);
			return DONT_SYNC_AGAIN;
		}

		if (ARCHIVE_STRANDABLE_BACKUP_STATES.includes(workload.backupState)) {
			await this.failBackupOnSilentMachine(workload);
			return DONT_SYNC_AGAIN;
		}

		if (workload.backupState !== BackupState.COMPLETED) {
			return DONT_SYNC_AGAIN;
		}

		if (
			!workload.machineId ||
			workload.runtimeLifecycle === null ||
			machineSilent(
				await this.machineService.findOne(workload.machineId),
				MACHINE_HEALTH_STALE_THRESHOLD_MS
			)
		) {
			await this.markArchived(workload);
			return DONT_SYNC_AGAIN;
		}
		if (
			workload.runtimeLifecycle !== WorkloadLifecycle.DESTROYED &&
			(await backupHoldsStoppedDisk(this.entityManager, workload))
		) {
			await this.updateWorkloadState(
				workload,
				{ state: workload.state },
				{ runtimeIntent: { lifecycle: WorkloadLifecycle.DESTROYED } }
			);
		}
		return DONT_SYNC_AGAIN;
	}

	private async failBackupOnSilentMachine(workload: Workload): Promise<void> {
		const machine = workload.machineId
			? await this.machineService.findOne(workload.machineId)
			: null;
		if (!machineLost(machine)) return;
		await this.backupState.update(workload.id, BackupState.ERROR, {
			backupErrorReason: SILENT_MACHINE_BACKUP_FAILURE,
			backupErrorCode: JobErrorCode.RUNTIME_UNAVAILABLE,
		});
	}

	private async markArchived(workload: Workload): Promise<void> {
		if (workload.state === WorkloadState.ERROR) {
			this.logger.warn(
				`Transitioning workload ${workload.id} from ERROR to ARCHIVED state (machine draining)`
			);
		}
		await this.updateWorkloadState(workload, {
			state: WorkloadState.ARCHIVED,
			machineId: null,
			recoverable: false,
		});
	}

	private async retryBackup(workload: Workload): Promise<void> {
		const retryKey = archiveBackupRetryKey(workload.id);
		const attempt = await incrementInFixedWindow(
			this.redis,
			retryKey,
			ARCHIVE_BACKUP_RETRY_WINDOW_SECONDS
		);
		if (attempt > ARCHIVE_BACKUP_RETRY_LIMIT) {
			if (workload.state !== WorkloadState.ERROR) {
				await this.updateWorkloadState(workload, {
					state: WorkloadState.ERROR,
					errorReason: ARCHIVE_BACKUP_RETRIES_EXHAUSTED_REASON,
					recoverable: workload.recoverable,
				});
			}
			return;
		}

		try {
			await this.backupRequests.setBackupPending(workload, {
				replaceCompleted: true,
			});
		} catch (error) {
			this.logger.warn(
				`Archive backup retry ${attempt} of workload ${workload.id} failed: ${errorMessage(error)}`
			);
		}
	}
}
