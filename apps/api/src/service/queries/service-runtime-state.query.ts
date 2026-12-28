/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';

const CHANGED_RUNTIME_SERVICES_SQL = `SELECT s.id
	FROM service s
	WHERE EXISTS (
		SELECT 1 FROM workload w
		LEFT JOIN workload_observed_status o ON o."workloadId" = w.id
		WHERE w."ownerKind" = ?
		  AND w."ownerId" = s.id::text
		  AND GREATEST(w."updatedAt", o."receivedAt") > s."runtimeStateCheckedAt" - make_interval(secs => ?)
	) OR EXISTS (
		SELECT 1 FROM service_rollout r
		WHERE r."serviceId" = s.id
		  AND r."updatedAt" > s."runtimeStateCheckedAt" - make_interval(secs => ?)
	)
	ORDER BY s."runtimeStateCheckedAt" ASC
	LIMIT ?`;

export async function changedRuntimeServiceIds(
	manager: EntityManager,
	{ overlapSeconds, limit }: { overlapSeconds: number; limit: number }
): Promise<string[]> {
	const rows = await manager.execute<{ id: string }[]>(
		CHANGED_RUNTIME_SERVICES_SQL,
		[WorkloadOwnerKind.SERVICE, overlapSeconds, overlapSeconds, limit]
	);
	return rows.map(({ id }) => id);
}
