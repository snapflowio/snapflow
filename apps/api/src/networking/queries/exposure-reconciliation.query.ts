/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { ACTIVE_BACKEND_STATES } from '../constants/exposure.constants';
import { NETWORKING_RECONCILIATION } from '../constants/networking.constants';
import { EXPOSURE_BACKEND_STATE } from '../enums/exposure-backend-state.enum';
import { EXPOSURE_DESIRED_STATE } from '../enums/exposure-desired-state.enum';
import { EXPOSURE_OBSERVED_STATE } from '../enums/exposure-observed-state.enum';

const LEASE_RENEWAL_FRACTION_DIVISOR = 2;

const MINIMUM_BACKEND_LEASE_MILLISECONDS =
	NETWORKING_RECONCILIATION.backendLeaseDurationMilliseconds /
	LEASE_RENEWAL_FRACTION_DIVISOR;

const ROUTED_BACKEND_STATES = sqlValueList([
	EXPOSURE_BACKEND_STATE.PENDING,
	EXPOSURE_BACKEND_STATE.ACTIVE,
]);

const LIVE_BACKEND_STATES = sqlValueList(ACTIVE_BACKEND_STATES);

const INSERT_RECONCILIATION_SQL = `INSERT INTO "exposure_reconciliation"
		("exposureId", "requestedGeneration", "attempt", "availableAt", "claimToken", "claimExpiresAt", "lastError")`;

const SELECT_RECONCILIATION_SQL = `${INSERT_RECONCILIATION_SQL}
	SELECT exposure."id", exposure."generation", 0, transaction_timestamp(), NULL, NULL, NULL
	FROM "exposure" exposure`;

const REQUEUE_SQL = `
	ON CONFLICT ("exposureId") DO UPDATE SET
		"requestedGeneration" = GREATEST("exposure_reconciliation"."requestedGeneration", EXCLUDED."requestedGeneration"),
		"attempt" = 0,
		"availableAt" = transaction_timestamp(),
		"lastError" = NULL,
		"updatedAt" = transaction_timestamp()`;

const UPSERT_RECONCILIATION_SQL = `${INSERT_RECONCILIATION_SQL}
	VALUES (?, ?, 0, transaction_timestamp(), NULL, NULL, NULL)${REQUEUE_SQL}`;

const RESET_CLAIM_SQL = `,
		"claimToken" = NULL,
		"claimExpiresAt" = NULL`;

const UNCLAIMED_ONLY_SQL = `
	WHERE "exposure_reconciliation"."claimToken" IS NULL`;

const CURRENT_PLACEMENT_SQL = `"workload_placement" placement
		ON placement."workloadId" = exposure."workloadId"
		AND placement."releasedAt" IS NULL`;

const QUEUED_SQL = `EXISTS (
			SELECT 1 FROM "exposure_reconciliation" work
			WHERE work."exposureId" = exposure."id"
		)`;

const NEEDS_BACKEND_SQL = `(
			exposure."desiredState" = '${EXPOSURE_DESIRED_STATE.ACTIVE}'
			AND (
				NOT EXISTS (
					SELECT 1 FROM "exposure_backend" backend
					JOIN "machine" machine ON machine."id" = backend."machineId"
					WHERE backend."exposureId" = exposure."id"
						AND backend."placementId" = placement."id"
						AND backend."exposureGeneration" = exposure."generation"
						AND backend."machineSessionGeneration" = machine."sessionGeneration"
						AND backend."state" IN (${ROUTED_BACKEND_STATES})
						AND backend."leaseExpiresAt" > transaction_timestamp() + ${MINIMUM_BACKEND_LEASE_MILLISECONDS} * interval '1 millisecond'
				)
				OR EXISTS (
					SELECT 1 FROM "exposure_backend" draining
					WHERE draining."exposureId" = exposure."id"
						AND draining."state" = '${EXPOSURE_BACKEND_STATE.DRAINING}'
						AND draining."drainDeadline" <= transaction_timestamp()
				)
			)
		)`;

const ENQUEUE_UNMATERIALIZED_SQL = `${SELECT_RECONCILIATION_SQL}
	LEFT JOIN ${CURRENT_PLACEMENT_SQL}
	WHERE NOT ${QUEUED_SQL}
		AND (
			exposure."desiredState" = '${EXPOSURE_DESIRED_STATE.DELETING}'
			OR (
				exposure."desiredState" = '${EXPOSURE_DESIRED_STATE.DELETED}'
				AND exposure."observedState" <> '${EXPOSURE_OBSERVED_STATE.DELETED}'
			)
			OR (
				exposure."desiredState" <> '${EXPOSURE_DESIRED_STATE.ACTIVE}'
				AND EXISTS (
					SELECT 1 FROM "exposure_backend" live
					WHERE live."exposureId" = exposure."id"
						AND live."state" IN (${LIVE_BACKEND_STATES})
				)
			)
			OR (
				exposure."desiredState" = '${EXPOSURE_DESIRED_STATE.ACTIVE}'
				AND placement."id" IS NULL
				AND exposure."observedState" <> '${EXPOSURE_OBSERVED_STATE.PENDING}'
			)
			OR (placement."id" IS NOT NULL AND ${NEEDS_BACKEND_SQL})
		)
	ORDER BY exposure."id"
	ON CONFLICT ("exposureId") DO NOTHING`;

function resumeSql(placementColumn: 'machineId' | 'workloadId'): string {
	return `${SELECT_RECONCILIATION_SQL}
	JOIN ${CURRENT_PLACEMENT_SQL}
	WHERE placement."${placementColumn}" = ?
		AND (${QUEUED_SQL} OR ${NEEDS_BACKEND_SQL})
	ORDER BY exposure."id"${REQUEUE_SQL}${RESET_CLAIM_SQL}`;
}

const RESUME_MACHINE_RECONCILIATIONS_SQL = resumeSql('machineId');

const RESUME_WORKLOAD_RECONCILIATIONS_SQL = resumeSql('workloadId');

export async function resumeMachineReconciliations(
	manager: EntityManager,
	machineId: string
): Promise<void> {
	await manager.execute(RESUME_MACHINE_RECONCILIATIONS_SQL, [machineId]);
}

export async function resumeWorkloadReconciliations(
	manager: EntityManager,
	workloadId: string
): Promise<void> {
	await manager.execute(RESUME_WORKLOAD_RECONCILIATIONS_SQL, [workloadId]);
}

export async function upsertExposureReconciliation(
	manager: EntityManager,
	exposureId: string,
	requestedGeneration: number,
	preserveClaim: boolean
): Promise<void> {
	await manager.execute(
		preserveClaim
			? `${UPSERT_RECONCILIATION_SQL}${UNCLAIMED_ONLY_SQL}`
			: `${UPSERT_RECONCILIATION_SQL}${RESET_CLAIM_SQL}`,
		[exposureId, requestedGeneration]
	);
}

export async function enqueueUnmaterializedExposures(
	manager: EntityManager
): Promise<void> {
	await manager.execute(ENQUEUE_UNMATERIALIZED_SQL);
}
