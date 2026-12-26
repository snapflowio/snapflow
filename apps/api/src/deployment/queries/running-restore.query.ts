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
import { RESTORE_DEPLOYMENT_KINDS } from '../constants/deployment.constants';

const RUNNING_RESTORE_SQL = `SELECT 1
	FROM deployment d
	JOIN job j ON j.id = d."machineJobId"
	WHERE j."resourceId" = ?
	  AND d.status = ?
	  AND d.kind = any(array[?]::varchar[])
	LIMIT 1`;

export async function isRestoring(
	manager: EntityManager,
	workloadId: string
): Promise<boolean> {
	const rows = await manager.execute<unknown[]>(RUNNING_RESTORE_SQL, [
		workloadId,
		DeploymentStatus.RUNNING,
		[...RESTORE_DEPLOYMENT_KINDS],
	]);
	return rows.length > 0;
}
