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
import { isRetryableWorkerError } from '../../../common/utils/error/classify-exception.util';
import { sanitizeWorkerError } from '../../../common/utils/error/sanitize-worker-error.util';
import { JobErrorCode } from '../../../machine-job/enums/job-error-code.enum';
import { BackupState } from '../../../volume/enums/backup-state.enum';
import { SYNC_INTERNAL_ERROR_REASON } from '../../constants/errors-for-recovery.constants';
import { Workload } from '../../entities/workload.entity';
import { WorkloadConflictException } from '../../exceptions/workload-conflict.exception';
import { WorkloadRepository } from '../../repositories/workload.repository';

function apiBackupErrorCode(error: unknown): JobErrorCode {
	return isRetryableWorkerError(error)
		? JobErrorCode.RUNTIME_UNAVAILABLE
		: JobErrorCode.UNKNOWN;
}

type BackupStateChange = Readonly<{
	backupSnapshot?: string | null;
	backupRegistryId?: string | null;
	backupErrorReason?: string | null;
	backupErrorCode?: JobErrorCode | null;
	recoverable?: boolean;
}>;

@Injectable()
export class WorkloadBackupStateService {
	private readonly logger = new Logger(WorkloadBackupStateService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly workloadRepository: WorkloadRepository
	) {}

	async update(
		workloadId: string,
		backupState: BackupState,
		change: BackupStateChange = {}
	): Promise<void> {
		const workload = await this.entityManager.findOneOrFail(Workload, {
			id: workloadId,
		});

		const updateData = Workload.getBackupStateUpdate(
			backupState,
			change.backupSnapshot,
			change.backupRegistryId,
			change.backupErrorReason,
			change.recoverable
		);
		if (change.backupErrorCode !== undefined) {
			updateData.backupErrorCode = change.backupErrorCode;
		}

		await this.workloadRepository.update(workloadId, {
			updateData,
			entity: workload,
		});
	}

	async recordFailure(workload: Workload, error: unknown): Promise<void> {
		await this.update(workload.id, BackupState.ERROR, {
			backupErrorReason: sanitizeWorkerError(error, SYNC_INTERNAL_ERROR_REASON),
			backupErrorCode: apiBackupErrorCode(error),
			recoverable: false,
		});
	}

	async markInProgressIfPending(
		workloadId: string,
		backupSnapshot: string
	): Promise<void> {
		try {
			await this.workloadRepository.updateWhere(workloadId, {
				updateData: { backupState: BackupState.IN_PROGRESS },
				whereCondition: { backupState: BackupState.PENDING, backupSnapshot },
			});
		} catch (error) {
			if (!(error instanceof WorkloadConflictException)) throw error;
			this.logger.debug(
				`Skipping InProgress transition for workload ${workloadId}: backup no longer PENDING`
			);
		}
	}
}
