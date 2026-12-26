/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { DELIVERY_TARGET_COLUMN } from '../constants/delivery.constants';
import type { DeliveryKind } from '../enums/delivery-kind.enum';
import { DeliveryStatus } from '../enums/delivery-status.enum';

const claimSql = (targetColumn: string) => `
	WITH leased AS (
		SELECT "organizationId", "${targetColumn}" AS target, count(*) AS "inFlight"
		FROM delivery
		WHERE status = ? AND kind = ? AND "lockedUntil" > transaction_timestamp()
		GROUP BY "organizationId", "${targetColumn}"
	),
	due AS (
		SELECT id, "organizationId", "${targetColumn}" AS target, "nextAttemptAt",
			row_number() OVER (
				PARTITION BY "${targetColumn}"
				ORDER BY "nextAttemptAt" ASC, id ASC
			) AS rank
		FROM delivery
		WHERE status = ? AND kind = ?
		  AND "nextAttemptAt" <= transaction_timestamp()
		  AND ("lockedUntil" IS NULL OR "lockedUntil" <= transaction_timestamp())
	),
	target_slots AS (
		SELECT due.id, due."organizationId",
			row_number() OVER (
				PARTITION BY due."organizationId"
				ORDER BY due."nextAttemptAt" ASC, due.id ASC
			) AS rank
		FROM due
		LEFT JOIN leased
		  ON leased.target = due.target
		 AND leased."organizationId" = due."organizationId"
		WHERE due.rank + COALESCE(leased."inFlight", 0) <= ?
	),
	candidates AS (
		SELECT delivery.id
		FROM delivery
		JOIN target_slots ON target_slots.id = delivery.id
		WHERE delivery.status = ?
		  AND delivery."nextAttemptAt" <= transaction_timestamp()
		  AND (delivery."lockedUntil" IS NULL OR delivery."lockedUntil" <= transaction_timestamp())
		  AND target_slots.rank + COALESCE((
			SELECT sum(leased."inFlight")
			FROM leased
			WHERE leased."organizationId" = target_slots."organizationId"
		  ), 0) <= ?
		ORDER BY delivery."nextAttemptAt" ASC, delivery.id ASC
		FOR UPDATE OF delivery SKIP LOCKED
		LIMIT ?
	)
	UPDATE delivery
	SET "lockId" = ?,
		"lockedUntil" = transaction_timestamp() + make_interval(secs => ?),
		"updatedAt" = transaction_timestamp()
	FROM candidates
	WHERE delivery.id = candidates.id
	RETURNING delivery.id`;

const RELEASE_AFTER_FAILURE_SQL = `
	UPDATE delivery
	SET "lockId" = NULL,
		"lockedUntil" = CASE WHEN attempts + 1 >= ? THEN NULL ELSE transaction_timestamp() + make_interval(secs => ?) END,
		attempts = attempts + 1,
		status = CASE WHEN attempts + 1 >= ? THEN ? ELSE status END,
		"nextAttemptAt" = CASE WHEN attempts + 1 >= ? THEN NULL ELSE "nextAttemptAt" END,
		"updatedAt" = transaction_timestamp()
	WHERE id = ? AND "lockId" = ?`;

export async function claimDueDeliveries(
	manager: EntityManager,
	params: Readonly<{
		kind: DeliveryKind;
		batchSize: number;
		perTargetLimit: number;
		perOrganizationLimit: number;
		lockId: string;
		leaseSeconds: number;
	}>
): Promise<string[]> {
	const { kind } = params;
	const rows = await manager.execute<{ id: string }[]>(
		claimSql(DELIVERY_TARGET_COLUMN[kind]),
		[
			DeliveryStatus.PENDING,
			kind,
			DeliveryStatus.PENDING,
			kind,
			params.perTargetLimit,
			DeliveryStatus.PENDING,
			params.perOrganizationLimit,
			params.batchSize,
			params.lockId,
			params.leaseSeconds,
		]
	);
	return rows.map(({ id }) => id);
}

export async function releaseDeliveryAfterFailure(
	manager: EntityManager,
	params: Readonly<{
		deliveryId: string;
		lockId: string;
		backoffSeconds: number;
		maximumAttempts: number;
	}>
): Promise<void> {
	await manager.execute(RELEASE_AFTER_FAILURE_SQL, [
		params.maximumAttempts,
		params.backoffSeconds,
		params.maximumAttempts,
		DeliveryStatus.FAILED,
		params.maximumAttempts,
		params.deliveryId,
		params.lockId,
	]);
}
