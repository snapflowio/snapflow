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
import type { Machine } from '../entities/machine.entity';
import { MachineState } from '../enums/machine-state.enum';

export async function vacatedMachineIds(
	manager: EntityManager
): Promise<string[]> {
	const rows = await manager.execute<Pick<Machine, 'id'>[]>(
		`SELECT machine.id
		   FROM "machine"
		  WHERE machine."withdrawnAt" IS NOT NULL
		    AND machine.state <> ?
		    AND NOT EXISTS (
		      SELECT 1 FROM "workload"
		       WHERE workload."machineId" = machine.id
		         AND workload."desiredState" <> ?
		    )
		  ORDER BY machine."withdrawnAt", machine.id`,
		[MachineState.DECOMMISSIONED, WorkloadDesiredState.DESTROYED]
	);
	return rows.map(({ id }) => id);
}
