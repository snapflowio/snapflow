/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type {
	JobResult,
	VolumeBackupResult,
} from '../../machine/dto/contract/job-result.dto';
import type { Job } from '../../machine-job/entities/job.entity';
import { JobStatus } from '../../machine-job/enums/job-status.enum';

type VolumeBackupJobKind = keyof Pick<
	JobResult,
	'createWorkloadBackup' | 'backupVolumes' | 'backupDetachedVolume'
>;

export function completedVolumeBackupResults(
	job: Pick<Job, 'id' | 'status' | 'resultMetadata'>,
	kind: VolumeBackupJobKind
): VolumeBackupResult[] {
	if (job.status !== JobStatus.COMPLETED) {
		return [];
	}
	const result = job.resultMetadata?.[kind];
	if (!result) {
		throw new Error(`Completed backup job ${job.id} has no result`);
	}
	return result.volumeBackups;
}
