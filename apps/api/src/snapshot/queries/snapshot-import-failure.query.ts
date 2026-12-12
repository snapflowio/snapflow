/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { QueryOrder } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import type { JobExecutionResultDto } from '../../machine-job/dto/job-execution-result.dto';
import { Job } from '../../machine-job/entities/job.entity';
import { JobStatus } from '../../machine-job/enums/job-status.enum';
import { JobType } from '../../machine-job/enums/job-type.enum';
import { ResourceType } from '../../machine-job/enums/resource-type.enum';

export async function lastInspectFailure(
	manager: EntityManager,
	snapshotId: string
): Promise<JobExecutionResultDto | null> {
	const job = await manager.findOne(
		Job,
		{
			resourceType: ResourceType.SNAPSHOT,
			resourceId: snapshotId,
			type: JobType.INSPECT_SNAPSHOT_IN_REGISTRY,
			status: JobStatus.FAILED,
		},
		{
			fields: ['executionResult'],
			orderBy: { completedAt: QueryOrder.DESC_NULLS_LAST },
		}
	);
	return job?.executionResult ?? null;
}
