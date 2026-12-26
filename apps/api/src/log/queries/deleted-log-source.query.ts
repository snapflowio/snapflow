/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { LogSourceKind } from '@snapflow/schemas/log/enums/log-source-kind.enum';
import { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';
import { WorkloadState } from '../../workload/enums/workload-state.enum';

const DELETED_WORKLOADS_SQL = `
	SELECT workload.id
	FROM workload
	WHERE workload.state = ?
	  AND workload."updatedAt" >= ?
	  AND (
		workload."ownerKind" = ?
		OR (workload."ownerKind" = ? AND NOT EXISTS (
			SELECT 1 FROM service WHERE service.id::text = workload."ownerId"
		))
		OR (workload."ownerKind" = ? AND NOT EXISTS (
			SELECT 1 FROM preview_deployment preview WHERE preview.id::text = workload."ownerId"
		))
	  )
	  AND EXISTS (
		SELECT 1
		FROM log_chunk chunk
		WHERE chunk."sourceKind" = ? AND chunk."sourceId" = workload.id
	  )
	ORDER BY workload.id
	LIMIT ?`;

export async function deletedWorkloadLogSources(
	manager: EntityManager,
	params: Readonly<{ destroyedSince: Date; limit: number }>
): Promise<string[]> {
	const rows = await manager.execute<{ id: string }[]>(DELETED_WORKLOADS_SQL, [
		WorkloadState.DESTROYED,
		params.destroyedSince,
		WorkloadOwnerKind.SANDBOX,
		WorkloadOwnerKind.SERVICE,
		WorkloadOwnerKind.PREVIEW,
		LogSourceKind.WORKLOAD,
		params.limit,
	]);
	return rows.map(({ id }) => id);
}
