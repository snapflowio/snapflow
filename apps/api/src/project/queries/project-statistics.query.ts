/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { ServiceKind } from '@snapflow/schemas/service/enums/service-kind.enum';
import type { ServiceRuntimeState } from '@snapflow/schemas/service/enums/service-runtime-state.enum';

export interface ServiceCount {
	kind: ServiceKind;
	runtimeState: ServiceRuntimeState;
	count: number;
}

export interface DeploymentCounts {
	recent: number;
	previous: number;
}

const ALL_SERVICES = { sql: '', parameters: [] };

const SERVICE_COUNTS_SQL = `SELECT s.kind, s."runtimeState", count(*)::int AS count
	FROM service s
	WHERE s."organizationId" = ?`;

const DEPLOYMENT_COUNTS_SQL = `SELECT
		count(*) FILTER (WHERE d."createdAt" >= ?)::int AS recent,
		count(*) FILTER (WHERE d."createdAt" < ?)::int AS previous
	FROM deployment d
	WHERE d."organizationId" = ? AND d."queueGroup" IS NOT NULL AND d."createdAt" >= ?`;

function serviceScope(column: string, serviceIds: readonly string[] | null) {
	return serviceIds
		? {
				sql: ` AND ${column} = ANY(ARRAY[?]::uuid[])`,
				parameters: [[...serviceIds]],
			}
		: ALL_SERVICES;
}

export function serviceCounts(
	manager: EntityManager,
	organizationId: string,
	serviceIds: readonly string[] | null
): Promise<ServiceCount[]> {
	const scope = serviceScope('s.id', serviceIds);
	return manager.execute<ServiceCount[]>(
		`${SERVICE_COUNTS_SQL}${scope.sql} GROUP BY s.kind, s."runtimeState"`,
		[organizationId, ...scope.parameters]
	);
}

export async function deploymentCounts(
	manager: EntityManager,
	organizationId: string,
	serviceIds: readonly string[] | null,
	{ recentSince, previousSince }: { recentSince: Date; previousSince: Date }
): Promise<DeploymentCounts> {
	const scope = serviceScope('d."serviceId"', serviceIds);
	const [counts] = await manager.execute<DeploymentCounts[]>(
		`${DEPLOYMENT_COUNTS_SQL}${scope.sql}`,
		[
			recentSince,
			recentSince,
			organizationId,
			previousSince,
			...scope.parameters,
		]
	);
	return counts;
}
