/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { DeploymentStatus } from '@snapflow/schemas/deployment/enums/deployment-status.enum';
import { JobStatus } from '../../machine-job/enums/job-status.enum';
import { DEPLOYMENT_MAINTENANCE_BATCH_SIZE } from '../constants/deployment.constants';

const UNSTARTED_RUNS_SQL = `SELECT d.id
	FROM deployment d
	LEFT JOIN job j ON j.id = d."machineJobId"
	WHERE d.status = ?
	  AND d."queueGroup" IS NULL
	  AND (
	    (j.status = ? AND j."availableAt" < ?)
	    OR (d."machineJobId" IS NULL AND d."startedAt" < ?)
	  )
	ORDER BY d."createdAt" ASC
	LIMIT ?`;

export async function unstartedRunIds(
	manager: EntityManager,
	availableBefore: Date
): Promise<string[]> {
	const rows = await manager.execute<{ id: string }[]>(UNSTARTED_RUNS_SQL, [
		DeploymentStatus.RUNNING,
		JobStatus.PENDING,
		availableBefore,
		availableBefore,
		DEPLOYMENT_MAINTENANCE_BATCH_SIZE,
	]);
	return rows.map(({ id }) => id);
}
