/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { DEPLOYMENTS_RETAINED_PER_OWNER } from '@snapflow/schemas/deployment/constants/deployment.constants';
import { FINISHED_DEPLOYMENT_STATUSES } from '@snapflow/schemas/deployment/enums/deployment-status.enum';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import {
	DEPLOYMENT_MAINTENANCE_BATCH_SIZE,
	DEPLOYMENT_OWNER_COLUMN,
} from '../constants/deployment.constants';

const OWNER_ID_SQL = `coalesce(${Object.values(DEPLOYMENT_OWNER_COLUMN)
	.map((column) => `"${column}"`)
	.join(', ')})`;

const EXPIRED_DEPLOYMENTS_SQL = `SELECT id FROM (
		SELECT id, status, row_number() OVER (
			PARTITION BY "ownerKind", "queueGroup" IS NULL, ${OWNER_ID_SQL}
			ORDER BY "createdAt" DESC, id DESC
		) AS position
		FROM deployment
	) ranked
	WHERE position > ? AND status IN (${sqlValueList(FINISHED_DEPLOYMENT_STATUSES)})
		AND NOT EXISTS (
			SELECT 1 FROM rollback
			WHERE rollback."deploymentId" = ranked.id AND rollback."removedAt" IS NULL
		)
	LIMIT ?`;

export async function expiredDeploymentIds(
	manager: EntityManager
): Promise<string[]> {
	const rows = await manager.execute<{ id: string }[]>(
		EXPIRED_DEPLOYMENTS_SQL,
		[DEPLOYMENTS_RETAINED_PER_OWNER, DEPLOYMENT_MAINTENANCE_BATCH_SIZE]
	);
	return rows.map(({ id }) => id);
}
