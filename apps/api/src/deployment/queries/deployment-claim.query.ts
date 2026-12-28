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
import { serviceMachineSql } from '../../environment/queries/environment-machine.query';
import {
	DEPLOYMENTS_CONCURRENCY_PER_MACHINE,
	DEPLOYMENTS_CONCURRENCY_PER_ORGANIZATION,
	RESTORE_DEPLOYMENT_KINDS,
} from '../constants/deployment.constants';

export interface ClaimableDeployment {
	id: string;
	machineId: string | null;
}

const CLAIMABLE_DEPLOYMENT_SQL = `SELECT d.id, target."machineId"
	FROM deployment d
	LEFT JOIN preview_deployment preview ON preview.id = d."previewDeploymentId"
	LEFT JOIN service s ON s.id = COALESCE(d."serviceId", preview."serviceId")
	LEFT JOIN environment e ON e.id = s."environmentId"
	CROSS JOIN LATERAL (
		SELECT ${serviceMachineSql('s', 'e')} AS "machineId"
	) target
	WHERE d.status = ?
	  AND d."queueGroup" IS NOT NULL
	  AND NOT EXISTS (
		SELECT 1 FROM deployment running
		WHERE running."queueGroup" = d."queueGroup" AND running.status = ?
	  )
	  AND NOT EXISTS (
		SELECT 1 FROM deployment earlier
		WHERE earlier."queueGroup" = d."queueGroup"
		  AND earlier.status = ?
		  AND (earlier."createdAt", earlier.id) < (d."createdAt", d.id)
	  )
	  AND NOT EXISTS (
		SELECT 1 FROM deployment restore
		WHERE restore."serviceId" = d."serviceId"
		  AND restore.status = ?
		  AND restore.kind = any(array[?]::varchar[])
	  )
	  AND (
		SELECT count(*) FROM deployment busy
		WHERE busy."organizationId" = d."organizationId"
		  AND busy."queueGroup" IS NOT NULL
		  AND busy.status = ?
	  ) < ?
	  AND (
		SELECT count(*) FROM deployment busy
		WHERE busy."organizationId" = d."organizationId"
		  AND busy."queueGroup" IS NOT NULL
		  AND busy.status = ?
		  AND busy."machineId" = target."machineId"
	  ) < ?
	ORDER BY d."createdAt" ASC, d.id ASC
	LIMIT 1
	FOR UPDATE OF d SKIP LOCKED`;

export async function claimableDeployment(
	manager: EntityManager
): Promise<ClaimableDeployment | null> {
	const rows = await manager.execute<ClaimableDeployment[]>(
		CLAIMABLE_DEPLOYMENT_SQL,
		[
			DeploymentStatus.QUEUED,
			DeploymentStatus.RUNNING,
			DeploymentStatus.QUEUED,
			DeploymentStatus.RUNNING,
			[...RESTORE_DEPLOYMENT_KINDS],
			DeploymentStatus.RUNNING,
			DEPLOYMENTS_CONCURRENCY_PER_ORGANIZATION,
			DeploymentStatus.RUNNING,
			DEPLOYMENTS_CONCURRENCY_PER_MACHINE,
		]
	);
	return rows[0] ?? null;
}
