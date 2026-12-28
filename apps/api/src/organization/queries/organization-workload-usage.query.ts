/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { START_ORIGIN_DESIRED_STATES } from '../../workload/constants/workload-state-machine.constants';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';
import { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';
import { CAPACITY_HOLD } from '../../workload/values/workload-hold-policy.value';
import type { WorkloadResourceAmounts } from '../utils/organization-usage.util';

const COMPUTE_HOLD = CAPACITY_HOLD.computeSql('workload');
const DISK_HOLD = CAPACITY_HOLD.diskSql('workload');
const START_REQUESTED = {
	sql: `(workload."desiredState" = ? AND workload.state = ANY(ARRAY[?]::workload_state_enum[]))`,
	bindings: [
		WorkloadDesiredState.STARTED,
		[...START_ORIGIN_DESIRED_STATES.keys()],
	],
};

type WorkloadUsageRow = Record<keyof WorkloadResourceAmounts, string>;

export async function organizationWorkloadUsage(
	manager: EntityManager,
	organizationId: string,
	excludedWorkloadIds: readonly string[]
): Promise<WorkloadResourceAmounts> {
	const [row] = await manager.execute<WorkloadUsageRow[]>(
		`SELECT COALESCE(SUM(held.cpu) FILTER (WHERE held.compute), 0) AS cpu,
		   COALESCE(SUM(held.mem) FILTER (WHERE held.compute), 0) AS memory,
		   COALESCE(SUM(held.disk) FILTER (WHERE held."diskHeld"), 0) AS disk,
		   COALESCE(SUM(held.gpu) FILTER (WHERE held.compute), 0) AS gpu
		 FROM (
		   SELECT workload.cpu, workload.mem, workload.disk, workload.gpu,
		     (${COMPUTE_HOLD.sql} OR ${START_REQUESTED.sql}) AS compute,
		     (${DISK_HOLD.sql} OR ${START_REQUESTED.sql}) AS "diskHeld"
		   FROM workload
		   WHERE workload."organizationId" = ?
		     AND workload."ownerKind" <> ?
		     AND workload.id <> ALL(ARRAY[?]::varchar[])
		 ) held`,
		[
			...COMPUTE_HOLD.bindings,
			...START_REQUESTED.bindings,
			...DISK_HOLD.bindings,
			...START_REQUESTED.bindings,
			organizationId,
			WorkloadOwnerKind.BUILD,
			[...excludedWorkloadIds],
		]
	);
	return {
		cpu: Number(row?.cpu ?? 0),
		memory: Number(row?.memory ?? 0),
		disk: Number(row?.disk ?? 0),
		gpu: Number(row?.gpu ?? 0),
	};
}
