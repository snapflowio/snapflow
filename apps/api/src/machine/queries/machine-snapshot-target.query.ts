/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { MachineSnapshotTarget } from '../entities/machine-snapshot-target.entity';

export type NewSnapshotTarget = Pick<
	MachineSnapshotTarget,
	'machineId' | 'snapshotRef' | 'reason'
> &
	Partial<Pick<MachineSnapshotTarget, 'template' | 'registryId' | 'requestId'>>;

export async function insertSnapshotTarget(
	manager: EntityManager,
	{
		machineId,
		snapshotRef,
		reason,
		template = null,
		registryId = null,
		requestId = null,
	}: NewSnapshotTarget
): Promise<boolean> {
	const inserted = await manager.execute<{ id: string }[]>(
		`insert into "machine_snapshot_target" ("machineId", "snapshotRef", "reason", "template", "registryId", "requestId")
		 values (?, ?, ?, ?, ?, ?)
		 on conflict ("machineId", "snapshotRef", "reason") where "requestId" is null do nothing
		 returning "id"`,
		[
			machineId,
			snapshotRef,
			reason,
			template && JSON.stringify(template),
			registryId,
			requestId,
		]
	);
	return inserted.length > 0;
}
