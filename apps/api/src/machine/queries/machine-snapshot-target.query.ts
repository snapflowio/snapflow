/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { MachineSnapshotTargetReason } from '../enums/machine-snapshot-target-reason.enum';
import type { SnapshotTemplatePreparation } from '../utils/proto/snapshot-template.util';

export async function insertSnapshotTarget(
	manager: EntityManager,
	machineId: string,
	snapshotRef: string,
	reason: MachineSnapshotTargetReason,
	template: SnapshotTemplatePreparation | null
): Promise<boolean> {
	const inserted = await manager.execute<{ id: string }[]>(
		`insert into "machine_snapshot_target" ("machineId", "snapshotRef", "reason", "template")
		 values (?, ?, ?, ?)
		 on conflict ("machineId", "snapshotRef", "reason") do nothing
		 returning "id"`,
		[machineId, snapshotRef, reason, template ? JSON.stringify(template) : null]
	);
	return inserted.length > 0;
}
