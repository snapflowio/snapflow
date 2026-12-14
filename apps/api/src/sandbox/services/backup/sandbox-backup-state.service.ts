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
import { Sandbox } from '../../entities/sandbox.entity';
import { SandboxConflictException } from '../../exceptions/sandbox-conflict.exception';
import { SandboxRepository } from '../../repositories/sandbox.repository';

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
export class SandboxBackupStateService {
	private readonly logger = new Logger(SandboxBackupStateService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly sandboxRepository: SandboxRepository
	) {}

	async update(
		sandboxId: string,
		backupState: BackupState,
		change: BackupStateChange = {}
	): Promise<void> {
		const sandbox = await this.entityManager.findOneOrFail(Sandbox, {
			id: sandboxId,
		});

		const updateData = Sandbox.getBackupStateUpdate(
			backupState,
			change.backupSnapshot,
			change.backupRegistryId,
			change.backupErrorReason,
			change.recoverable
		);
		if (change.backupErrorCode !== undefined) {
			updateData.backupErrorCode = change.backupErrorCode;
		}

		await this.sandboxRepository.update(sandboxId, {
			updateData,
			entity: sandbox,
		});
	}

	async recordFailure(sandbox: Sandbox, error: unknown): Promise<void> {
		await this.update(sandbox.id, BackupState.ERROR, {
			backupErrorReason: sanitizeWorkerError(error, SYNC_INTERNAL_ERROR_REASON),
			backupErrorCode: apiBackupErrorCode(error),
			recoverable: false,
		});
	}

	async markInProgressIfPending(sandboxId: string): Promise<void> {
		try {
			await this.sandboxRepository.updateWhere(sandboxId, {
				updateData: { backupState: BackupState.IN_PROGRESS },
				whereCondition: { backupState: BackupState.PENDING },
			});
		} catch (error) {
			if (!(error instanceof SandboxConflictException)) throw error;
			this.logger.debug(
				`Skipping InProgress transition for sandbox ${sandboxId}: backup no longer PENDING`
			);
		}
	}
}
