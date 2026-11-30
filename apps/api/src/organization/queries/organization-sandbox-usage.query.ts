/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { START_ORIGIN_DESIRED_STATES } from '../../sandbox/constants/sandbox-state-machine.constants';
import { SandboxDesiredState } from '../../sandbox/enums/sandbox-desired-state.enum';
import { CAPACITY_HOLD } from '../../sandbox/values/sandbox-hold-policy.value';
import type {
	SandboxResourceAmounts,
	SandboxUsageScope,
} from '../utils/organization-usage.util';

const COMPUTE_HOLD = CAPACITY_HOLD.computeSql('sandbox');
const DISK_HOLD = CAPACITY_HOLD.diskSql('sandbox');
const START_REQUESTED = {
	sql: `(sandbox."desiredState" = ? AND sandbox.state = ANY(ARRAY[?]::sandbox_state_enum[]))`,
	bindings: [
		SandboxDesiredState.STARTED,
		[...START_ORIGIN_DESIRED_STATES.keys()],
	],
};

interface SandboxUsageRow {
	cpu: string;
	memory: string;
	disk: string;
	gpu: string;
}

export async function organizationSandboxUsage(
	manager: EntityManager,
	{ organizationId, sandboxClass }: SandboxUsageScope,
	excludeSandboxId: string | null
): Promise<SandboxResourceAmounts> {
	const [row] = await manager.execute<SandboxUsageRow[]>(
		`SELECT COALESCE(SUM(held.cpu) FILTER (WHERE held.compute), 0) AS cpu,
		   COALESCE(SUM(held.mem) FILTER (WHERE held.compute), 0) AS memory,
		   COALESCE(SUM(held.disk) FILTER (WHERE held."diskHeld"), 0) AS disk,
		   COALESCE(SUM(held.gpu) FILTER (WHERE held.compute), 0) AS gpu
		 FROM (
		   SELECT sandbox.cpu, sandbox.mem, sandbox.disk, sandbox.gpu,
		     (${COMPUTE_HOLD.sql} OR ${START_REQUESTED.sql}) AS compute,
		     (${DISK_HOLD.sql} OR ${START_REQUESTED.sql}) AS "diskHeld"
		   FROM sandbox
		   WHERE sandbox."organizationId" = ?
		     AND sandbox."sandboxClass" = ?
		     AND sandbox.id IS DISTINCT FROM ?
		 ) held`,
		[
			...COMPUTE_HOLD.bindings,
			...START_REQUESTED.bindings,
			...DISK_HOLD.bindings,
			...START_REQUESTED.bindings,
			organizationId,
			sandboxClass,
			excludeSandboxId,
		]
	);
	return {
		cpu: Number(row?.cpu ?? 0),
		memory: Number(row?.memory ?? 0),
		disk: Number(row?.disk ?? 0),
		gpu: Number(row?.gpu ?? 0),
	};
}
