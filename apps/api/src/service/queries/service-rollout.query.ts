/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { DeploymentStatus } from '@snapflow/schemas/deployment/enums/deployment-status.enum';
import { UNFINISHED_ROLLOUT_STAGES } from '../enums/service-rollout-stage.enum';

const ABANDONED_ROLLOUTS_SQL = `SELECT r."serviceId"
	FROM service_rollout r
	WHERE r.stage = any(array[?]::varchar[])
	  AND NOT EXISTS (
		SELECT 1 FROM deployment d
		WHERE d.id = r."deploymentId" AND d.status = any(array[?]::varchar[])
	  )
	ORDER BY r."updatedAt" ASC
	LIMIT ?`;

export async function abandonedRolloutServiceIds(
	manager: EntityManager,
	limit: number
): Promise<string[]> {
	const rows = await manager.execute<{ serviceId: string }[]>(
		ABANDONED_ROLLOUTS_SQL,
		[
			[...UNFINISHED_ROLLOUT_STAGES],
			[DeploymentStatus.QUEUED, DeploymentStatus.RUNNING],
			limit,
		]
	);
	return rows.map(({ serviceId }) => serviceId);
}
