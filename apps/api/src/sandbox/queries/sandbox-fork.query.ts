/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { SandboxDesiredState } from '../enums/sandbox-desired-state.enum';

const ACTIVE_FORK_CHILD_SQL = `SELECT EXISTS (
	SELECT 1
	FROM sandbox_fork fork
	INNER JOIN sandbox child ON child.id = fork."childId"
	WHERE fork."parentId" = ? AND child."desiredState" <> ?
) AS exists`;

const FORK_ANCESTRY_SQL = `WITH RECURSIVE ancestry AS (
	SELECT fork."parentId" AS id,
	       1 AS depth,
	       ARRAY[fork."childId", fork."parentId"]::varchar[] AS path
	FROM sandbox_fork fork
	INNER JOIN sandbox parent
		ON parent.id = fork."parentId"
		AND parent."organizationId" = ?
	WHERE fork."childId" = ?
	UNION ALL
	SELECT fork."parentId" AS id,
	       ancestry.depth + 1,
	       ancestry.path || fork."parentId"
	FROM ancestry
	INNER JOIN sandbox_fork fork ON fork."childId" = ancestry.id
	INNER JOIN sandbox parent
		ON parent.id = fork."parentId"
		AND parent."organizationId" = ?
	WHERE ancestry.depth < ?
	  AND NOT fork."parentId" = ANY(ancestry.path)
)
SELECT id FROM ancestry ORDER BY depth DESC`;

export async function hasActiveForkChild(
	manager: EntityManager,
	sandboxId: string
): Promise<boolean> {
	const [row] = await manager.execute<{ exists: boolean }[]>(
		ACTIVE_FORK_CHILD_SQL,
		[sandboxId, SandboxDesiredState.DESTROYED]
	);
	return row?.exists === true;
}

export async function forkAncestorIds(
	manager: EntityManager,
	organizationId: string,
	sandboxId: string,
	maximumDepth: number
): Promise<string[]> {
	const rows = await manager.execute<{ id: string }[]>(FORK_ANCESTRY_SQL, [
		organizationId,
		sandboxId,
		organizationId,
		maximumDepth,
	]);
	return rows.map(({ id }) => id);
}
