/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { NETWORKING_RECONCILIATION } from '../constants/networking.constants';
import { EXPOSURE_BACKEND_STATE } from '../enums/exposure-backend-state.enum';
import { EXPOSURE_DESIRED_STATE } from '../enums/exposure-desired-state.enum';
import { EXPOSURE_OBSERVED_STATE } from '../enums/exposure-observed-state.enum';

const LEASE_RENEWAL_FRACTION_DIVISOR = 2;

const UPSERT_RECONCILIATION_SQL = `INSERT INTO "sandbox_exposure_reconciliation"
		("exposureId", "requestedGeneration", "attempt", "availableAt", "claimToken", "claimExpiresAt", "lastError")
	VALUES (?, ?, 0, transaction_timestamp(), NULL, NULL, NULL)
	ON CONFLICT ("exposureId") DO UPDATE SET
		"requestedGeneration" = GREATEST("sandbox_exposure_reconciliation"."requestedGeneration", EXCLUDED."requestedGeneration"),
		"attempt" = 0,
		"availableAt" = transaction_timestamp(),
		"lastError" = NULL,
		"updatedAt" = transaction_timestamp()`;

const RESET_CLAIM_SQL = `,
		"claimToken" = NULL,
		"claimExpiresAt" = NULL`;

const UNCLAIMED_ONLY_SQL = `
	WHERE "sandbox_exposure_reconciliation"."claimToken" IS NULL`;

const ENQUEUE_UNMATERIALIZED_SQL = `INSERT INTO "sandbox_exposure_reconciliation"
		("exposureId", "requestedGeneration", "attempt", "availableAt", "claimToken", "claimExpiresAt", "lastError")
	SELECT exposure."id", exposure."generation", 0, transaction_timestamp(), NULL, NULL, NULL
	FROM "sandbox_exposure" exposure
	WHERE (exposure."desiredState" <> ? OR exposure."observedState" <> ?)
		AND NOT EXISTS (
			SELECT 1 FROM "sandbox_exposure_reconciliation" work
			WHERE work."exposureId" = exposure."id"
		)
		AND (
			exposure."desiredState" = ?
			OR NOT EXISTS (
				SELECT 1 FROM "sandbox_exposure_backend" backend
				WHERE backend."exposureId" = exposure."id"
					AND backend."exposureGeneration" = exposure."generation"
					AND backend."state" IN (?, ?)
					AND backend."leaseExpiresAt" > transaction_timestamp() + (? * interval '1 millisecond')
					AND backend."machineSessionGeneration" = (
						SELECT machine."sessionGeneration"
						FROM "machine" machine
						WHERE machine."id" = backend."machineId"
					)
			)
			OR EXISTS (
				SELECT 1 FROM "sandbox_exposure_backend" draining
				WHERE draining."exposureId" = exposure."id"
					AND draining."state" = ?
					AND draining."drainDeadline" <= transaction_timestamp()
			)
		)
	ON CONFLICT ("exposureId") DO NOTHING`;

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
	await manager.execute(ENQUEUE_UNMATERIALIZED_SQL, [
		EXPOSURE_DESIRED_STATE.DELETED,
		EXPOSURE_OBSERVED_STATE.DELETED,
		EXPOSURE_DESIRED_STATE.DELETING,
		EXPOSURE_BACKEND_STATE.PENDING,
		EXPOSURE_BACKEND_STATE.ACTIVE,
		NETWORKING_RECONCILIATION.backendLeaseDurationMilliseconds /
			LEASE_RENEWAL_FRACTION_DIVISOR,
		EXPOSURE_BACKEND_STATE.DRAINING,
	]);
}
