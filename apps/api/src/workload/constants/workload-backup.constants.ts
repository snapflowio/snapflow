/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	MILLISECONDS_PER_HOUR,
	MILLISECONDS_PER_SECOND,
	SECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';
import { JobErrorCode } from '../../machine-job/enums/job-error-code.enum';

export const BACKUP_REPOSITORY = {
	PREFIX: 'backup-',
	TAG_UNSAFE_CHARACTERS: /[:.]/g,
	TAG_SEPARATOR: '-',
} as const;

export const BACKUP_STALE_TIMEOUT_MS = 2 * MILLISECONDS_PER_HOUR;
export const BACKUP_STALE_ERROR_MESSAGE = 'Backup timed out after 2 hours';

export const RETRYABLE_BACKUP_ERROR_CODES: readonly JobErrorCode[] = [
	JobErrorCode.HOST_IO_FAILED,
	JobErrorCode.IMAGE_UNAVAILABLE,
	JobErrorCode.DEADLINE_EXCEEDED,
	JobErrorCode.MACHINE_BUSY,
	JobErrorCode.INSUFFICIENT_CAPACITY,
	JobErrorCode.RUNTIME_UNAVAILABLE,
	JobErrorCode.UNKNOWN,
];

export const BACKUP_FAILED_ERROR_MESSAGE =
	'The machine could not store the backup. Snapflow tries again on its own, or you can back up again now.';

export const BACKUP_NOT_STORED_ERROR_MESSAGE =
	'The machine reported the backup as done, but Snapflow storage does not hold it. Snapflow tries again on its own.';

export const BACKUP_MAX_WORKER_ERRORS = 10;
export const BACKUP_WORKER_ERROR_WINDOW_SECONDS = 5 * SECONDS_PER_MINUTE;

export const BACKUP_WORKER_LOCK_TTL_SECONDS = 5 * SECONDS_PER_MINUTE;
export const BACKUP_MAINTENANCE_LOCK_TTL_SECONDS = 5 * SECONDS_PER_MINUTE;
export const WORKLOAD_BACKUP_LOCK_TTL_SECONDS = 60;
export const WORKLOAD_STOP_BACKUP_LOCK_TTL_SECONDS = 30;
export const MACHINE_BACKUP_LOCK_TTL_SECONDS = 10;
export const MACHINE_BACKUP_LOCK_WAIT_MILLISECONDS =
	10 * MILLISECONDS_PER_SECOND;

export const BackupJobName = {
	CHECK_PENDING: 'check-backup-states',
	CHECK_IN_PROGRESS: 'check-backup-states-in-progress',
	CHECK_ERRORED_DRAINING: 'check-backup-states-errored-draining',
	SYNC_STOP_STATE: 'sync-stop-state-create-backups',
	CHECK_STALE: 'check-stale-in-progress-backups',
	RETRY_ERRORED: 'retry-errored-backups',
	DELETE_DESTROYED_REPOSITORIES: 'delete-destroyed-backup-repositories',
} as const;

export function workloadBackupLockKey(workloadId: string): string {
	return `sandbox-backup-${workloadId}`;
}

export function machineBackupLockKey(machineId: string): string {
	return `machine-${machineId}-backup-lock`;
}

export const BACKUP_POLICY = {
	retryIntervalHours: 1,
	vcpusPerConcurrentBackup: 4,
	maximumConcurrentBackupsPerMachine: 8,
} as const;

export function concurrentBackupLimit(machineCpu: number): number {
	return Math.min(
		BACKUP_POLICY.maximumConcurrentBackupsPerMachine,
		Math.max(1, Math.floor(machineCpu / BACKUP_POLICY.vcpusPerConcurrentBackup))
	);
}
