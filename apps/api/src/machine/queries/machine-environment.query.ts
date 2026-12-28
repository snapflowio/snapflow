/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { RolloutProgression } from '../../service/utils/readiness/serving-replicas.util';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';
import { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';
import { WorkloadState } from '../../workload/enums/workload-state.enum';

const ENVIRONMENT_WORKLOADS_SQL = `SELECT service."environmentId" AS "environmentId",
		coalesce(preview."appName", service."appName") AS "appName",
		workload.id,
		workload.state = ? AND workload."desiredState" = ? AS started,
		observed."workloadReadyAt" IS NOT NULL AS ready,
		CASE WHEN rollout.id IS NOT NULL THEN jsonb_build_object(
			'stage', rollout.stage,
			'strategy', rollout.strategy,
			'previousWorkloadIds', rollout."previousWorkloadIds"
		) END AS rollout
	FROM workload
	LEFT JOIN workload_observed_status observed ON observed."workloadId" = workload.id
	LEFT JOIN preview_deployment preview ON preview.id = CASE WHEN workload."ownerKind" = ? THEN workload."ownerId"::uuid END
	LEFT JOIN application ON application."serviceId" = preview."serviceId"
	JOIN service ON service.id = CASE WHEN workload."ownerKind" = ? THEN workload."ownerId"::uuid ELSE preview."serviceId" END
		AND service."organizationId" = workload."organizationId"
	JOIN environment ON environment.id = service."environmentId"
		AND environment."organizationId" = service."organizationId"
	LEFT JOIN service_rollout rollout ON rollout."serviceId" = service.id AND preview.id IS NULL
	WHERE workload.id = ANY(ARRAY[?]::varchar[])
		AND workload."desiredState" <> ?
		AND NOT service."detachFromEnvironmentNetwork"
		AND (preview.id IS NULL OR application."previewJoinsEnvironmentNetwork")
	UNION ALL
	SELECT sandbox."environmentId", sandbox.id, workload.id,
		workload.state = ? AND workload."desiredState" = ?,
		observed."workloadReadyAt" IS NOT NULL,
		NULL::jsonb
	FROM sandbox
	JOIN workload ON workload.id = sandbox."workloadId"
	LEFT JOIN workload_observed_status observed ON observed."workloadId" = workload.id
	WHERE workload.id = ANY(ARRAY[?]::varchar[])
		AND workload."desiredState" <> ?
		AND sandbox."joinEnvironmentNetwork"
	ORDER BY "environmentId" ASC, id ASC`;

export interface EnvironmentWorkload {
	environmentId: string;
	appName: string;
	id: string;
	started: boolean;
	ready: boolean;
	rollout: RolloutProgression | null;
}

export function environmentWorkloads(
	manager: EntityManager,
	workloadIds: readonly string[]
): Promise<EnvironmentWorkload[]> {
	return manager.execute<EnvironmentWorkload[]>(ENVIRONMENT_WORKLOADS_SQL, [
		WorkloadState.STARTED,
		WorkloadDesiredState.STARTED,
		WorkloadOwnerKind.PREVIEW,
		WorkloadOwnerKind.SERVICE,
		[...workloadIds],
		WorkloadDesiredState.DESTROYED,
		WorkloadState.STARTED,
		WorkloadDesiredState.STARTED,
		[...workloadIds],
		WorkloadDesiredState.DESTROYED,
	]);
}
