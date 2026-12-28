/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { JobStatus } from '../enums/job-status.enum';

interface ExpiredLeaseMachineRow {
	machineId: string;
}

export async function machinesWithExpiredLeases(
	manager: EntityManager,
	now: Date,
	limit: number
): Promise<string[]> {
	const rows = await manager.execute<ExpiredLeaseMachineRow[]>(
		`SELECT "machineId"
		   FROM "job"
		  WHERE status = ? AND "leaseExpiresAt" <= ?
		  GROUP BY "machineId"
		  ORDER BY MIN("leaseExpiresAt")
		  LIMIT ?`,
		[JobStatus.IN_PROGRESS, now, limit]
	);
	return rows.map(({ machineId }) => machineId);
}
