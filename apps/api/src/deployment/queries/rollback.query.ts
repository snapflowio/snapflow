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
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { UNFINISHED_ROLLOUT_STAGES } from '../../service/enums/service-rollout-stage.enum';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';
import { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';
import { WorkloadState } from '../../workload/enums/workload-state.enum';
import {
	DEPLOYMENT_MAINTENANCE_BATCH_SIZE,
	ROLLBACKS_RETAINED_PER_SERVICE,
} from '../constants/deployment.constants';

const NEXT_ROLLBACK_VERSION_SQL = `SELECT COALESCE(MAX(version), 0) + 1 AS next
	FROM rollback WHERE "serviceId" = ?`;

const DISCARDABLE_ROLLBACKS_SQL = `SELECT r.id
	FROM rollback r
	WHERE r."removedAt" IS NOT NULL
	  AND (r."serviceId" IS NULL OR EXISTS (
		SELECT 1 FROM workload replica
		WHERE replica."ownerKind" = ?
		  AND replica."ownerId" = r."serviceId"::text
		  AND replica.state <> ?
	  ))
	  AND NOT EXISTS (
		SELECT 1 FROM workload
		WHERE workload.state <> ?
		  AND jsonb_exists_any(
			workload."runtimeRegistries",
			ARRAY(SELECT image.value FROM jsonb_each_text(r.images) AS image)
		  )
	  )
	  AND NOT EXISTS (
		SELECT 1 FROM service_rollout
		WHERE service_rollout."serviceId" = r."serviceId"
		  AND service_rollout.stage IN (${sqlValueList(UNFINISHED_ROLLOUT_STAGES)})
	  )
	  AND NOT EXISTS (
		SELECT 1 FROM deployment d
		WHERE d.status IN (${sqlValueList(ACTIVE_DEPLOYMENT_STATUSES)})
		  AND (d."rollbackId" = r.id OR d."queueGroup" = r."serviceId")
	  )
	ORDER BY r."removedAt" ASC, r.id ASC
	LIMIT ?`;

const REFERENCED_ROLLBACK_IMAGES_SQL = `SELECT DISTINCT image.value AS ref
	FROM rollback r, jsonb_each_text(r.images) AS image
	WHERE r.id <> ? AND image.value = ANY(ARRAY[?]::text[])`;

const EXCESS_ROLLBACKS_SQL = `SELECT id FROM (
		SELECT r.id, r."versionId", service."deployedVersionId",
			row_number() OVER (PARTITION BY r."serviceId" ORDER BY r.version DESC) AS position
		FROM rollback r
		JOIN service ON service.id = r."serviceId"
		WHERE r."removedAt" IS NULL
	) ranked
	WHERE position > ? AND "deployedVersionId" IS DISTINCT FROM "versionId"
	LIMIT ?`;

const RUNNING_VERSION_SQL = `SELECT service."deployedVersionId" AS "versionId"
	FROM service
	WHERE service.id = ? AND EXISTS (
		SELECT 1 FROM workload
		WHERE workload."ownerKind" = ?
		  AND workload."ownerId" = service.id::text
		  AND workload."desiredState" <> ?
	)`;

export async function runningVersionId(
	manager: EntityManager,
	serviceId: string
): Promise<string | null> {
	const [service] = await manager.execute<{ versionId: string | null }[]>(
		RUNNING_VERSION_SQL,
		[serviceId, WorkloadOwnerKind.SERVICE, WorkloadDesiredState.DESTROYED]
	);
	return service?.versionId ?? null;
}

export async function excessRollbackIds(
	manager: EntityManager
): Promise<string[]> {
	const rows = await manager.execute<{ id: string }[]>(EXCESS_ROLLBACKS_SQL, [
		ROLLBACKS_RETAINED_PER_SERVICE,
		DEPLOYMENT_MAINTENANCE_BATCH_SIZE,
	]);
	return rows.map(({ id }) => id);
}

export async function nextRollbackVersion(
	manager: EntityManager,
	serviceId: string
): Promise<number> {
	const rows = await manager.execute<{ next: string | number }[]>(
		NEXT_ROLLBACK_VERSION_SQL,
		[serviceId]
	);
	return Number(rows[0]?.next);
}

export async function discardableRollbackIds(
	manager: EntityManager
): Promise<string[]> {
	const rows = await manager.execute<{ id: string }[]>(
		DISCARDABLE_ROLLBACKS_SQL,
		[
			WorkloadOwnerKind.SERVICE,
			WorkloadState.DESTROYED,
			WorkloadState.DESTROYED,
			DEPLOYMENT_MAINTENANCE_BATCH_SIZE,
		]
	);
	return rows.map(({ id }) => id);
}

export async function referencedRollbackImages(
	manager: EntityManager,
	refs: readonly string[],
	excludedRollbackId: string
): Promise<Set<string>> {
	const rows = await manager.execute<{ ref: string }[]>(
		REFERENCED_ROLLBACK_IMAGES_SQL,
		[excludedRollbackId, refs]
	);
	return new Set(rows.map(({ ref }) => ref));
}
