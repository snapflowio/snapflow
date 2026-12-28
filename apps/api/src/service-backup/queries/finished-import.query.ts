/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { JobStatus } from '../../machine-job/enums/job-status.enum';
import { JobType } from '../../machine-job/enums/job-type.enum';

const FINISHED_JOB_STATUSES: readonly JobStatus[] = [
	JobStatus.COMPLETED,
	JobStatus.FAILED,
];

export async function importJobsFinished(
	manager: EntityManager,
	objectKeys: readonly string[],
	since: Date
): Promise<ReadonlyMap<string, boolean>> {
	if (objectKeys.length === 0) return new Map();
	const rows = await manager.execute<
		{ objectKey: string; finished: boolean }[]
	>(
		`SELECT restore."objectKey", bool_and(restore.finished) AS finished FROM (
			SELECT job.payload #>> '{execFromObject,object,objectKey}' AS "objectKey",
				job."createdAt",
				job.status = ANY(ARRAY[?]::job_status_enum[]) AND job."completedAt" IS NOT NULL AS finished
			FROM job
			WHERE job.type = ?
		) restore
		WHERE restore."objectKey" = ANY(ARRAY[?]::text[])
			AND (restore."createdAt" >= ? OR NOT restore.finished)
		GROUP BY restore."objectKey"`,
		[FINISHED_JOB_STATUSES, JobType.EXEC_FROM_OBJECT, objectKeys, since]
	);
	return new Map(rows.map(({ objectKey, finished }) => [objectKey, finished]));
}
