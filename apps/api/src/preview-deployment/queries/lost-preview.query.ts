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
import { DeploymentTrigger } from '@snapflow/schemas/deployment/enums/deployment-trigger.enum';
import { DeployTarget } from '@snapflow/schemas/environment/enums/deploy-target.enum';
import { ServiceStatus } from '@snapflow/schemas/service/enums/service-status.enum';
import { serviceMachineSql } from '../../environment/queries/environment-machine.query';
import { MachineState } from '../../machine/enums/machine-state.enum';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';
import { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';
import { displacedWorkloadSql } from '../../workload/utils/state/displaced-workload.util';
import { PREVIEW_RECOVERY } from '../constants/preview-deployment.constants';

const LOST_PREVIEWS_SQL = `SELECT preview.id, preview."organizationId"
	FROM preview_deployment preview
	JOIN service ON service.id = preview."serviceId"
	JOIN environment ON environment.id = service."environmentId"
	LEFT JOIN LATERAL (
		SELECT deployment.status, deployment."trigger", deployment."createdAt"
		FROM deployment
		WHERE deployment."previewDeploymentId" = preview.id
		ORDER BY deployment."createdAt" DESC, deployment.id DESC
		LIMIT 1
	) latest ON TRUE
	LEFT JOIN LATERAL (
		SELECT workload."machineId", workload.state, workload."desiredState",
			workload."stopRequest", workload."fundsStoppedAt"
		FROM workload
		WHERE workload."ownerKind" = ?
			AND workload."ownerId" = preview.id::text
			AND workload."desiredState" <> ?
		ORDER BY workload."createdAt" DESC
		LIMIT 1
	) live ON TRUE
	LEFT JOIN machine ON machine.id = live."machineId"
	WHERE COALESCE(service."deployTargetOverride", environment."deployTarget") = ?
		AND latest.status <> ALL(ARRAY[?]::varchar[])
		AND (latest."trigger" <> ? OR latest."createdAt" <= transaction_timestamp() - make_interval(hours => ?))
		AND CASE WHEN live."machineId" IS NULL
			THEN preview.status = ? OR (latest."trigger" = ? AND latest.status = ?)
			ELSE (live."desiredState" = ? OR (live."desiredState" = ? AND live."fundsStoppedAt" IS NULL))
				AND (machine."withdrawnAt" IS NOT NULL
					OR ${displacedWorkloadSql('live')}
					OR (machine.draining AND ?)
					OR (machine.state <> ? AND COALESCE(machine."lastHealthyAt", machine."createdAt")
						< transaction_timestamp() - make_interval(mins => ?)))
				AND ${serviceMachineSql('service', 'environment')} IS DISTINCT FROM live."machineId"
		END
	ORDER BY latest."createdAt", preview.id
	LIMIT ?`;

export interface LostPreview {
	id: string;
	organizationId: string;
}

export function lostPreviews(
	manager: EntityManager,
	leavesWhenDraining: boolean
): Promise<LostPreview[]> {
	return manager.execute<LostPreview[]>(LOST_PREVIEWS_SQL, [
		WorkloadOwnerKind.PREVIEW,
		WorkloadDesiredState.DESTROYED,
		DeployTarget.AUTO,
		[DeploymentStatus.QUEUED, DeploymentStatus.RUNNING],
		DeploymentTrigger.SYSTEM,
		PREVIEW_RECOVERY.retryHours,
		ServiceStatus.DONE,
		DeploymentTrigger.SYSTEM,
		DeploymentStatus.ERROR,
		WorkloadDesiredState.STARTED,
		WorkloadDesiredState.STOPPED,
		leavesWhenDraining,
		MachineState.READY,
		PREVIEW_RECOVERY.graceMinutes,
		PREVIEW_RECOVERY.batchSize,
	]);
}
