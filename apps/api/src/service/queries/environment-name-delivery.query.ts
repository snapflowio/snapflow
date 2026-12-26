/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';

export interface MachineRevision {
	id: string;
	revision: string;
}

const DESIRED_REVISIONS_SQL = `SELECT machine.id, machine."desiredStateRevision" AS revision
	FROM machine
	WHERE machine.id = ANY(ARRAY[?]::uuid[])`;

const UNACKNOWLEDGED_MACHINES_SQL = `SELECT target.id
	FROM unnest(ARRAY[?]::uuid[], ARRAY[?]::bigint[]) AS target(id, revision)
	JOIN machine ON machine.id = target.id
	WHERE machine."appliedDesiredStateRevision" < target.revision
		AND EXISTS (
			SELECT 1 FROM machine_session session
			WHERE session."machineId" = machine.id
				AND session.generation = machine."sessionGeneration"
				AND session."revokedAt" IS NULL
				AND session."expiresAt" > now()
		)`;

export function desiredRevisions(
	manager: EntityManager,
	machineIds: readonly string[]
): Promise<MachineRevision[]> {
	return manager.execute<MachineRevision[]>(DESIRED_REVISIONS_SQL, [
		[...machineIds],
	]);
}

export async function unacknowledgedMachines(
	manager: EntityManager,
	targets: readonly MachineRevision[]
): Promise<number> {
	if (targets.length === 0) return 0;
	const rows = await manager.execute<{ id: string }[]>(
		UNACKNOWLEDGED_MACHINES_SQL,
		[targets.map(({ id }) => id), targets.map(({ revision }) => revision)]
	);
	return rows.length;
}
