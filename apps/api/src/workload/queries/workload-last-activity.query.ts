/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { Workload } from '../entities/workload.entity';
import type { WorkloadLastActivity } from '../entities/workload-last-activity.entity';

export type WorkloadActivityUpdate = Pick<
	WorkloadLastActivity,
	'lastActivityAt'
> & {
	workloadId: Workload['id'];
};

export async function upsertWorkloadLastActivity(
	manager: EntityManager,
	values: readonly WorkloadActivityUpdate[]
): Promise<void> {
	const placeholders = values.map(() => '(?, ?)').join(', ');
	const parameters = values.flatMap(({ workloadId, lastActivityAt }) => [
		workloadId,
		lastActivityAt,
	]);
	await manager.execute(
		`INSERT INTO workload_last_activity ("workloadId", "lastActivityAt")
		 VALUES ${placeholders}
		 ON CONFLICT ("workloadId") DO UPDATE
		 SET "lastActivityAt" = EXCLUDED."lastActivityAt"
		 WHERE workload_last_activity."lastActivityAt" < EXCLUDED."lastActivityAt"`,
		parameters
	);
}
