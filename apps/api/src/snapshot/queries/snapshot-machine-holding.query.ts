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
import { MachineState } from '../../machine/enums/machine-state.enum';
import { SnapshotMachine } from '../entities/snapshot-machine.entity';
import { SnapshotMachineState } from '../enums/snapshot-machine-state.enum';

const IMAGE_HELD_BY_READY_MACHINE_SQL = `SELECT EXISTS (
	SELECT 1
	FROM snapshot_machine
	INNER JOIN machine ON machine.id = snapshot_machine."machineId"
	WHERE snapshot_machine."snapshotRef" = ?
	  AND snapshot_machine.state = ?
	  AND machine.state = ?
	  AND machine.unschedulable = false AND machine.draining = false
) AS exists`;

export async function lastDownloadReport(
	manager: EntityManager,
	machineId: string,
	refs: readonly string[]
): Promise<Date | null> {
	const [latest] = await manager.find(
		SnapshotMachine,
		{
			machineId,
			snapshotRef: { $in: [...refs] },
			state: { $ne: SnapshotMachineState.FAILED },
		},
		{ orderBy: { observedAt: QueryOrder.DESC }, limit: 1 }
	);
	return latest?.observedAt ?? null;
}

export async function imageHeldByReadyMachine(
	manager: EntityManager,
	ref: string
): Promise<boolean> {
	const rows = await manager.execute<{ exists: boolean }[]>(
		IMAGE_HELD_BY_READY_MACHINE_SQL,
		[ref, SnapshotMachineState.PRESENT, MachineState.READY]
	);
	return rows[0]?.exists === true;
}
