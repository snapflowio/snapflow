/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { UNFINISHED_JOB_STATUSES } from '../../machine-job/constants/job-execution.constants';
import { Job } from '../../machine-job/entities/job.entity';
import { JobType } from '../../machine-job/enums/job-type.enum';
import { ResourceType } from '../../machine-job/enums/resource-type.enum';

interface BackupCustody {
	volumeId: string;
	machineId: string;
	fencingToken: string;
}

export async function yieldingBackupJobId(
	manager: EntityManager,
	{ volumeId, machineId, fencingToken }: BackupCustody
): Promise<string | null> {
	const jobs = await manager.find(Job, {
		type: JobType.BACKUP_DETACHED_VOLUME,
		resourceType: ResourceType.VOLUME,
		resourceId: volumeId,
		machineId,
		status: { $in: [...UNFINISHED_JOB_STATUSES] },
	});
	const yielding = jobs.find(({ payload }) => {
		const backup = payload?.backupDetachedVolume;
		return (
			backup?.yieldsToAttachment === true &&
			backup.volumeBackup.fencingToken === fencingToken
		);
	});
	return yielding?.id ?? null;
}
