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
import { WorkloadRuntimeState } from '../../workload/enums/workload-runtime-state.enum';
import { WorkloadState } from '../../workload/enums/workload-state.enum';

const PENDING_PASSWORDS_SQL = `SELECT service."organizationId", service.id AS "serviceId"
	FROM "database"
	JOIN service ON service.id = "database"."serviceId"
	WHERE "database"."passwordChangeStartedAt" < ?
	  AND EXISTS (
		SELECT 1 FROM workload
		JOIN workload_observed_status observed ON observed."workloadId" = workload.id
		WHERE workload."ownerKind" = ? AND workload."ownerId" = service.id::text
		  AND workload."desiredState" <> ? AND workload.state = ?
		  AND observed.state = ? AND observed."workloadReadyAt" IS NOT NULL
	  )
	ORDER BY "database"."passwordSettlementTriedAt" ASC NULLS FIRST,
		"database"."passwordChangeStartedAt" ASC
	LIMIT ?`;

export interface PendingDatabasePassword {
	organizationId: string;
	serviceId: string;
}

export function pendingDatabasePasswords(
	manager: EntityManager,
	startedBefore: Date,
	limit: number
): Promise<PendingDatabasePassword[]> {
	return manager.execute<PendingDatabasePassword[]>(PENDING_PASSWORDS_SQL, [
		startedBefore,
		WorkloadOwnerKind.SERVICE,
		WorkloadDesiredState.DESTROYED,
		WorkloadState.STARTED,
		WorkloadRuntimeState.STARTED,
		limit,
	]);
}
