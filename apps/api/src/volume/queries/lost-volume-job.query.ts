/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { lostMachineSql } from '../../machine/queries/lost-machine.query';
import { UNFINISHED_JOB_STATUSES } from '../../machine-job/constants/job-execution.constants';
import type { Job } from '../../machine-job/entities/job.entity';
import { JobType } from '../../machine-job/enums/job-type.enum';
import { LOST_MACHINE_RELOCATION } from '../../service/constants/service.constants';

const CANCELLED_JOB_TYPES: readonly JobType[] = [
	JobType.BACKUP_DETACHED_VOLUME,
	JobType.RESTORE_VOLUME,
	JobType.RESIZE_VOLUME,
];

export type LostVolumeJob = Pick<Job, 'id' | 'machineId'>;

export function lostVolumeJobs(
	manager: EntityManager,
	limit: number
): Promise<LostVolumeJob[]> {
	return manager.execute<LostVolumeJob[]>(
		`SELECT job.id, job."machineId" AS "machineId"
		FROM job JOIN machine ON machine.id = job."machineId"
		WHERE job.status = ANY(ARRAY[?]::job_status_enum[]) AND job.type = ANY(ARRAY[?]::varchar[])
			AND ${lostMachineSql('machine', LOST_MACHINE_RELOCATION.DATA_GRACE_MINUTES)}
		ORDER BY job."createdAt", job.id
		LIMIT ?`,
		[UNFINISHED_JOB_STATUSES, CANCELLED_JOB_TYPES, limit]
	);
}
