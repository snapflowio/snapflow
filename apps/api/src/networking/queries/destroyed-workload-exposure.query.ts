/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';
import { EXPOSURE_DESIRED_STATE } from '../enums/exposure-desired-state.enum';

const DESTROYED_WORKLOADS_WITH_LIVE_EXPOSURES_SQL = `SELECT DISTINCT exposure."workloadId" AS "workloadId"
	FROM "exposure" exposure
	JOIN "workload" ON workload.id = exposure."workloadId"
	WHERE workload."desiredState" = ?
		AND exposure."desiredState" NOT IN (?, ?)
	ORDER BY 1
	LIMIT ?`;

export async function destroyedWorkloadsWithLiveExposures(
	manager: EntityManager,
	limit: number
): Promise<string[]> {
	const rows = await manager.execute<{ workloadId: string }[]>(
		DESTROYED_WORKLOADS_WITH_LIVE_EXPOSURES_SQL,
		[
			WorkloadDesiredState.DESTROYED,
			EXPOSURE_DESIRED_STATE.DELETING,
			EXPOSURE_DESIRED_STATE.DELETED,
			limit,
		]
	);
	return rows.map(({ workloadId }) => workloadId);
}
