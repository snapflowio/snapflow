/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { InjectRedis } from '@nestjs-modules/ioredis';
import { SECONDS_PER_MINUTE } from '@snapflow/schemas/common/constants/time.constants';
import Redis from 'ioredis';
import { errorMessage } from '../../../common/utils/error/error.util';
import { incrementInFixedWindow } from '../../../infra/redis/utils/redis-window-counter.util';
import { MACHINE_HEALTH_STALE_THRESHOLD_MS } from '../../../machine/constants/machine.constants';
import { MachineState } from '../../../machine/enums/machine-state.enum';
import { MachineService } from '../../../machine/services/machine.service';
import { JobErrorCode } from '../../../machine-job/enums/job-error-code.enum';
import { BackupState } from '../../../volume/enums/backup-state.enum';
import { MACHINE_UNAVAILABLE_GRACE_MILLISECONDS } from '../../constants/sandbox.constants';
import {
	ARCHIVABLE_STATES,
	ARCHIVE_STRANDABLE_BACKUP_STATES,
} from '../../constants/sandbox-state-machine.constants';
import { Sandbox } from '../../entities/sandbox.entity';
import { SandboxLifecycle } from '../../enums/sandbox-lifecycle.enum';
import { SandboxState } from '../../enums/sandbox-state.enum';
import { SandboxRepository } from '../../repositories/sandbox.repository';
import { SandboxBackupRequestService } from '../../services/backup/sandbox-backup-request.service';
import { SandboxBackupStateService } from '../../services/backup/sandbox-backup-state.service';
import {
	DONT_SYNC_AGAIN,
	machineSilent,
	SandboxAction,
	SyncState,
} from './sandbox.action';

const ARCHIVE_BACKUP_RETRY_LIMIT = 3;
const ARCHIVE_BACKUP_RETRY_WINDOW_MINUTES = 12;
const ARCHIVE_BACKUP_RETRY_WINDOW_SECONDS =
	ARCHIVE_BACKUP_RETRY_WINDOW_MINUTES * SECONDS_PER_MINUTE;
const ARCHIVE_BACKUP_RETRIES_EXHAUSTED_REASON = `Failed to archive sandbox after ${ARCHIVE_BACKUP_RETRY_LIMIT} retries`;
const SILENT_MACHINE_BACKUP_FAILURE =
	'The machine of the sandbox is offline, so it could not back up the sandbox for archiving.';

function archiveBackupRetryKey(sandboxId: string): string {
	return `archive-error-retry-${sandboxId}`;
}

@Injectable()
export class SandboxArchiveAction extends SandboxAction {
	constructor(
		protected readonly machineService: MachineService,
		protected readonly sandboxRepository: SandboxRepository,
		@InjectRedis() private readonly redis: Redis,
		private readonly backupRequests: SandboxBackupRequestService,
		private readonly backupState: SandboxBackupStateService
	) {
		super(machineService, sandboxRepository);
	}

	async run(sandbox: Sandbox): Promise<SyncState> {
		if (!ARCHIVABLE_STATES.includes(sandbox.state)) {
			return DONT_SYNC_AGAIN;
		}

		if (sandbox.backupState === BackupState.ERROR) {
			await this.retryBackup(sandbox);
			return DONT_SYNC_AGAIN;
		}

		if (ARCHIVE_STRANDABLE_BACKUP_STATES.includes(sandbox.backupState)) {
			await this.failBackupOnSilentMachine(sandbox);
			return DONT_SYNC_AGAIN;
		}

		if (sandbox.backupState !== BackupState.COMPLETED) {
			return DONT_SYNC_AGAIN;
		}

		if (
			!sandbox.machineId ||
			sandbox.runtimeLifecycle === null ||
			machineSilent(
				await this.machineService.findOne(sandbox.machineId),
				MACHINE_HEALTH_STALE_THRESHOLD_MS
			)
		) {
			await this.markArchived(sandbox);
			return DONT_SYNC_AGAIN;
		}
		if (sandbox.runtimeLifecycle !== SandboxLifecycle.DESTROYED) {
			await this.updateSandboxState(
				sandbox,
				{ state: sandbox.state },
				{ runtimeIntent: { lifecycle: SandboxLifecycle.DESTROYED } }
			);
		}
		return DONT_SYNC_AGAIN;
	}

	private async failBackupOnSilentMachine(sandbox: Sandbox): Promise<void> {
		const machine = sandbox.machineId
			? await this.machineService.findOne(sandbox.machineId)
			: null;
		if (
			machine?.state === MachineState.READY ||
			!machineSilent(machine, MACHINE_UNAVAILABLE_GRACE_MILLISECONDS)
		) {
			return;
		}
		await this.backupState.update(sandbox.id, BackupState.ERROR, {
			backupErrorReason: SILENT_MACHINE_BACKUP_FAILURE,
			backupErrorCode: JobErrorCode.RUNTIME_UNAVAILABLE,
		});
	}

	private async markArchived(sandbox: Sandbox): Promise<void> {
		if (sandbox.state === SandboxState.ERROR) {
			this.logger.warn(
				`Transitioning sandbox ${sandbox.id} from ERROR to ARCHIVED state (machine draining)`
			);
		}
		await this.updateSandboxState(sandbox, {
			state: SandboxState.ARCHIVED,
			machineId: null,
			recoverable: false,
		});
	}

	private async retryBackup(sandbox: Sandbox): Promise<void> {
		const retryKey = archiveBackupRetryKey(sandbox.id);
		const attempt = await incrementInFixedWindow(
			this.redis,
			retryKey,
			ARCHIVE_BACKUP_RETRY_WINDOW_SECONDS
		);
		if (attempt > ARCHIVE_BACKUP_RETRY_LIMIT) {
			if (sandbox.state !== SandboxState.ERROR) {
				await this.updateSandboxState(sandbox, {
					state: SandboxState.ERROR,
					errorReason: ARCHIVE_BACKUP_RETRIES_EXHAUSTED_REASON,
					recoverable: sandbox.recoverable,
				});
			}
			return;
		}

		try {
			await this.backupRequests.setBackupPending(sandbox, {
				replaceCompleted: true,
			});
		} catch (error) {
			this.logger.warn(
				`Archive backup retry ${attempt} of sandbox ${sandbox.id} failed: ${errorMessage(error)}`
			);
		}
	}
}
