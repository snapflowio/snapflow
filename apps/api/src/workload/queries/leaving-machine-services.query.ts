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
import { DeployTarget } from '@snapflow/schemas/environment/enums/deploy-target.enum';
import type { Workload } from '../entities/workload.entity';
import { WorkloadDesiredState } from '../enums/workload-desired-state.enum';
import { WorkloadOwnerKind } from '../enums/workload-owner-kind.enum';
import { WorkloadState } from '../enums/workload-state.enum';

type WorkloadIdRow = Pick<Workload, 'id'>;

const AUTOMATIC_SERVICE_WORKLOADS_SQL = `SELECT workload.id FROM workload
	JOIN service ON service.id::text = workload."ownerId"
	JOIN environment ON environment.id = service."environmentId"
	WHERE workload."machineId" = ? AND workload."ownerKind" = ? AND workload."desiredState" <> ?
		AND COALESCE(service."deployTargetOverride", environment."deployTarget") = ?
		AND (NOT ?::boolean OR NOT EXISTS (
			SELECT 1 FROM volume
			WHERE volume.id = service."dataVolumeId" AND volume."homeMachineId" = workload."machineId"
				AND volume."backupArtifactId" IS NULL
		))`;

const RETIRABLE_SERVICE_WORKLOADS_SQL = `SELECT workload.id FROM workload
	WHERE workload."machineId" = ? AND workload."ownerKind" = ANY(ARRAY[?]::workload_owner_kind_enum[])
		AND workload.pending = false AND workload."desiredState" <> ?
		AND (workload.state = ?
			OR (workload.state = ? AND (? OR workload.id NOT IN (${AUTOMATIC_SERVICE_WORKLOADS_SQL}))))
		AND NOT EXISTS (
			SELECT 1 FROM deployment
			WHERE COALESCE(deployment."serviceId", deployment."previewDeploymentId")::text = workload."ownerId"
				AND deployment.status = ANY(ARRAY[?]::varchar[])
		)
	ORDER BY workload.id ASC LIMIT ?`;

export interface AutomaticServices {
	recoverableOnly: boolean;
}

function automaticServiceBindings(
	machineId: string,
	{ recoverableOnly }: AutomaticServices
): (string | boolean)[] {
	return [
		machineId,
		WorkloadOwnerKind.SERVICE,
		WorkloadDesiredState.DESTROYED,
		DeployTarget.AUTO,
		recoverableOnly,
	];
}

export async function automaticServiceWorkloadIds(
	manager: EntityManager,
	machineId: string,
	automatic: AutomaticServices
): Promise<string[]> {
	const rows = await manager.execute<WorkloadIdRow[]>(
		AUTOMATIC_SERVICE_WORKLOADS_SQL,
		automaticServiceBindings(machineId, automatic)
	);
	return rows.map(({ id }) => id);
}

export function retirableServiceWorkloads(
	manager: EntityManager,
	{
		machineId,
		includeAutomatic,
		recoverableOnly,
		limit,
	}: AutomaticServices & {
		machineId: string;
		includeAutomatic: boolean;
		limit: number;
	}
): Promise<WorkloadIdRow[]> {
	return manager.execute<WorkloadIdRow[]>(RETIRABLE_SERVICE_WORKLOADS_SQL, [
		machineId,
		[WorkloadOwnerKind.SERVICE, WorkloadOwnerKind.PREVIEW],
		WorkloadDesiredState.DESTROYED,
		WorkloadState.ERROR,
		WorkloadState.STOPPED,
		includeAutomatic,
		...automaticServiceBindings(machineId, { recoverableOnly }),
		[DeploymentStatus.QUEUED, DeploymentStatus.RUNNING],
		limit,
	]);
}
