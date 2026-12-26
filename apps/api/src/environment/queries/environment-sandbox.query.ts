/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import {
	type ProjectScope,
	scopeAllows,
} from '../../organization/utils/project-scope.util';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';

export interface EnvironmentSandboxCount {
	projectId: string;
	environmentId: string;
	count: number;
}

const SANDBOX_IN_ENVIRONMENT_SQL = `SELECT EXISTS (
		SELECT 1 FROM sandbox
		JOIN workload ON workload.id = sandbox."workloadId"
		WHERE sandbox."environmentId" = ANY(ARRAY[?]::uuid[]) AND workload."desiredState" <> ?
	) AS exists`;

const SANDBOX_COUNTS_SQL = `SELECT environment."projectId", environment.id AS "environmentId", count(*)::int AS count
	FROM sandbox
	JOIN workload ON workload.id = sandbox."workloadId"
	JOIN environment ON environment.id = sandbox."environmentId"
	WHERE environment."organizationId" = ? AND workload."desiredState" <> ?`;

export async function environmentsHaveSandboxes(
	manager: EntityManager,
	environmentIds: readonly string[]
): Promise<boolean> {
	if (environmentIds.length === 0) return false;
	const [row] = await manager.execute<{ exists: boolean }[]>(
		SANDBOX_IN_ENVIRONMENT_SQL,
		[[...environmentIds], WorkloadDesiredState.DESTROYED]
	);
	return row.exists;
}

export async function environmentSandboxCounts(
	manager: EntityManager,
	organizationId: string,
	projectIds: readonly string[] | null,
	scope: ProjectScope
): Promise<EnvironmentSandboxCount[]> {
	if (projectIds?.length === 0) return [];
	const counts = await manager.execute<EnvironmentSandboxCount[]>(
		`${SANDBOX_COUNTS_SQL}${projectIds ? ' AND environment."projectId" = ANY(ARRAY[?]::uuid[])' : ''}
	GROUP BY environment.id`,
		[
			organizationId,
			WorkloadDesiredState.DESTROYED,
			...(projectIds ? [[...projectIds]] : []),
		]
	);
	return counts.filter((environment) => scopeAllows(scope, environment));
}

export function totalSandboxes(
	counts: readonly Pick<EnvironmentSandboxCount, 'count'>[]
): number {
	return counts.reduce((total, { count }) => total + count, 0);
}
