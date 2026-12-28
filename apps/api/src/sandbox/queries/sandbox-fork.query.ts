/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { raw } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';
import { WorkloadState } from '../../workload/enums/workload-state.enum';

const CREATING_FORK_CHILD_SQL = `SELECT EXISTS (
	SELECT 1
	FROM sandbox_fork fork
	INNER JOIN workload child ON child.id = fork."childId"
	WHERE fork."parentId" = ? AND child.state = ?
) AS exists`;

const FORK_ANCESTRY_SQL = `WITH RECURSIVE ancestry AS (
	SELECT fork."parentId" AS id,
	       1 AS depth,
	       ARRAY[fork."childId", fork."parentId"]::varchar[] AS path
	FROM sandbox_fork fork
	INNER JOIN workload parent
		ON parent.id = fork."parentId"
		AND parent."organizationId" = ?
	WHERE fork."childId" = ?
	UNION ALL
	SELECT fork."parentId" AS id,
	       ancestry.depth + 1,
	       ancestry.path || fork."parentId"
	FROM ancestry
	INNER JOIN sandbox_fork fork ON fork."childId" = ancestry.id
	INNER JOIN workload parent
		ON parent.id = fork."parentId"
		AND parent."organizationId" = ?
	WHERE ancestry.depth < ?
	  AND NOT fork."parentId" = ANY(ancestry.path)
)
SELECT id FROM ancestry ORDER BY depth DESC`;

export async function hasCreatingForkChild(
	manager: EntityManager,
	sandboxId: string
): Promise<boolean> {
	const [row] = await manager.execute<{ exists: boolean }[]>(
		CREATING_FORK_CHILD_SQL,
		[sandboxId, WorkloadState.CREATING]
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

const FORKS_THROUGH_DELETED_SQL = `(
	WITH RECURSIVE source AS (
		SELECT ?::varchar AS id
		UNION
		SELECT fork."childId"
		FROM source
		INNER JOIN sandbox_fork fork ON fork."parentId" = source.id
		INNER JOIN workload child
			ON child.id = fork."childId"
			AND child."organizationId" = ?
		WHERE child.state = ? OR child."desiredState" = ?
	)
	SELECT id FROM source
)`;

export function forkChildFilter(
	organizationId: string,
	parentId: string,
	includeDestroyed: boolean
) {
	const parentFilter = includeDestroyed
		? { parentId }
		: {
				[raw(
					(alias: string) =>
						`${alias}."parentId" IN ${FORKS_THROUGH_DELETED_SQL}`,
					[
						parentId,
						organizationId,
						WorkloadState.DESTROYED,
						WorkloadDesiredState.DESTROYED,
					]
				)]: true,
			};
	return {
		...parentFilter,
		[raw(
			(alias: string) => `EXISTS (
	SELECT 1
	FROM workload child
	WHERE child.id = ${alias}."childId"
	  AND child."organizationId" = ?
	  AND (?::boolean OR child.state <> ?)
)`,
			[organizationId, includeDestroyed, WorkloadState.DESTROYED]
		)]: true,
	};
}
