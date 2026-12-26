/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { addMilliseconds } from '../../common/utils/time.util';
import type { Job } from '../../machine-job/entities/job.entity';
import { JobErrorCode } from '../../machine-job/enums/job-error-code.enum';
import {
	VOLUME_BACKUP,
	VOLUME_BACKUP_RETRY,
} from '../constants/volume-backup.constants';
import type { Volume } from '../entities/volume.entity';
import { VolumeBackupState } from '../enums/volume-backup-state.enum';

export function volumeBackupFailureReason(
	job: Pick<Job, 'executionResult'>
): string {
	return job.executionResult?.errorCode === JobErrorCode.INSUFFICIENT_CAPACITY
		? VOLUME_BACKUP.CAPACITY_REASON
		: VOLUME_BACKUP.FAILED_REASON;
}

export function recordVolumeBackupFailure(
	volume: Volume,
	reason: string,
	failedAt: Date
): void {
	volume.backupState = VolumeBackupState.ERROR;
	volume.backupErrorReason = reason;
	volume.backupFailureCount += 1;
	volume.backupFailingSince ??= failedAt;
	volume.backupRetryAt = addMilliseconds(
		failedAt,
		Math.min(
			VOLUME_BACKUP_RETRY.MAXIMUM_DELAY_MILLISECONDS,
			VOLUME_BACKUP_RETRY.BASE_DELAY_MILLISECONDS *
				2 ** (volume.backupFailureCount - 1)
		)
	);
}

export function clearVolumeBackupFailure(volume: Volume): void {
	volume.backupErrorReason = null;
	volume.backupFailureCount = 0;
	volume.backupRetryAt = null;
	volume.backupFailingSince = null;
}

export function resetVolumeBackupAlert(volume: Volume): void {
	volume.backupFailingSince = null;
	volume.backupFailureNotifiedAt = null;
}
