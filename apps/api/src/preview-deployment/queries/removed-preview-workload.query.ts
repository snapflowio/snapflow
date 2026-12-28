/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';
import { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';
import { PREVIEW_WORKLOAD_SWEEP } from '../constants/preview-deployment.constants';

const REMOVED_PREVIEW_WORKLOADS_SQL = `SELECT workload.id
	FROM workload
	WHERE workload."ownerKind" = ?
	  AND workload."desiredState" <> ?
	  AND NOT EXISTS (
		SELECT 1 FROM preview_deployment
		WHERE preview_deployment.id::text = workload."ownerId"
	  )
	ORDER BY workload."createdAt"
	LIMIT ?`;

export async function removedPreviewWorkloadIds(
	manager: EntityManager
): Promise<string[]> {
	const rows = await manager.execute<{ id: string }[]>(
		REMOVED_PREVIEW_WORKLOADS_SQL,
		[
			WorkloadOwnerKind.PREVIEW,
			WorkloadDesiredState.DESTROYED,
			PREVIEW_WORKLOAD_SWEEP.batchSize,
		]
	);
	return rows.map(({ id }) => id);
}
