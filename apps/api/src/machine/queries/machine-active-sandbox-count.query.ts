/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { SandboxPlacement } from '../../sandbox/entities/sandbox-placement.entity';
import { SandboxDesiredState } from '../../sandbox/enums/sandbox-desired-state.enum';

type ActiveSandboxCountRow = Pick<SandboxPlacement, 'machineId'> & {
	total: number;
};

export async function activeSandboxCounts(
	manager: EntityManager,
	machineIds: readonly string[]
): Promise<Map<string, number>> {
	if (machineIds.length === 0) return new Map();
	const rows = await manager.execute<ActiveSandboxCountRow[]>(
		`SELECT "machineId", count(*)::int AS total
		FROM "sandbox"
		WHERE "machineId" = ANY(ARRAY[?]::uuid[]) AND "desiredState" <> ?
		GROUP BY "machineId"`,
		[machineIds, SandboxDesiredState.DESTROYED]
	);
	return new Map(rows.map((row) => [row.machineId, row.total]));
}
