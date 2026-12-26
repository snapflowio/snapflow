/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { ACTIVE_DEPLOYMENT_STATUSES } from '@snapflow/schemas/deployment/enums/deployment-status.enum';
import { keysetRows } from '../../common/utils/pagination/keyset-pages.util';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { UNFINISHED_ROLLOUT_STAGES } from '../../service/enums/service-rollout-stage.enum';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';
import { WorkloadState } from '../../workload/enums/workload-state.enum';
import {
	BUILD_IMAGES_RETAINED_PER_SERVICE,
	BUILD_MAINTENANCE_BATCH_SIZE,
} from '../constants/build.constants';
import { BuildStatus } from '../enums/build-status.enum';

const ACTIVE_DEPLOYMENTS = sqlValueList(ACTIVE_DEPLOYMENT_STATUSES);

const ABANDONED_BUILDS_SQL = `SELECT id, "createdAt"::text AS "createdAt" FROM build
	WHERE CASE WHEN status = ? THEN NOT EXISTS (
			SELECT 1 FROM deployment
			WHERE deployment.id = build."deploymentId"
				AND deployment.status IN (${ACTIVE_DEPLOYMENTS})
		) ELSE EXISTS (
			SELECT 1 FROM workload
			WHERE workload.id = build."workloadId"::text
				AND workload."desiredState" <> ?
		) END`;

const UNUSED_BUILDS_SQL = `SELECT id, "createdAt"::text AS "createdAt" FROM (
		SELECT build.*, row_number() OVER (
			PARTITION BY "serviceId", "previewDeploymentId", "containerName", status = ?
			ORDER BY "createdAt" DESC, id DESC
		) AS position
		FROM build
		WHERE status <> ?
	) ranked
	WHERE ("serviceId" IS NULL OR position > ? OR ("previewDeploymentId" IS NOT NULL AND NOT EXISTS (
			SELECT 1 FROM preview_deployment
			WHERE preview_deployment.id = ranked."previewDeploymentId"
		)))
		AND NOT EXISTS (
			SELECT 1 FROM workload
			WHERE jsonb_exists(workload."runtimeRegistries", ranked.repository || '@' || ranked.digest)
				AND workload.state <> ?
		)
		AND NOT EXISTS (
			SELECT 1 FROM rollback, jsonb_each_text(rollback.images) AS image
			WHERE rollback."organizationId" = ranked."organizationId"
				AND rollback."removedAt" IS NULL
				AND image.value = ranked.repository || '@' || ranked.digest
		)
		AND NOT EXISTS (
			SELECT 1 FROM service_rollout
			WHERE service_rollout."serviceId" = ranked."serviceId"
				AND service_rollout.stage IN (${sqlValueList(UNFINISHED_ROLLOUT_STAGES)})
		)
		AND NOT EXISTS (
			SELECT 1 FROM deployment
			WHERE deployment."queueGroup" = COALESCE(ranked."previewDeploymentId", ranked."serviceId")
				AND deployment.status IN (${ACTIVE_DEPLOYMENTS})
		)`;

interface MaintainedBuild {
	id: string;
	createdAt: string;
}

function buildsOldestFirst(
	manager: EntityManager,
	sql: string,
	bindings: readonly (string | number)[]
) {
	return keysetRows<MaintainedBuild, MaintainedBuild>({
		limit: BUILD_MAINTENANCE_BATCH_SIZE,
		load: (after, limit) =>
			manager.execute<MaintainedBuild[]>(
				`${sql}
				${after ? 'AND ("createdAt", id) > (?::timestamptz, ?::uuid)' : ''}
				ORDER BY "createdAt", id LIMIT ?`,
				[...bindings, ...(after ? [after.createdAt, after.id] : []), limit]
			),
		keyOf: (build) => build,
	});
}

export function abandonedBuilds(manager: EntityManager) {
	return buildsOldestFirst(manager, ABANDONED_BUILDS_SQL, [
		BuildStatus.RUNNING,
		WorkloadDesiredState.DESTROYED,
	]);
}

export function unusedBuilds(manager: EntityManager) {
	return buildsOldestFirst(manager, UNUSED_BUILDS_SQL, [
		BuildStatus.COMPLETED,
		BuildStatus.RUNNING,
		BUILD_IMAGES_RETAINED_PER_SERVICE,
		WorkloadState.DESTROYED,
	]);
}
