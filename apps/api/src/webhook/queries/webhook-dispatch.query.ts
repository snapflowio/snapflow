/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { WebhookDeliveryStatus } from '../enums/webhook-delivery-status.enum';
import { WebhookEndpointDisabledReason } from '../enums/webhook-endpoint-disabled-reason.enum';

const CLAIM_SQL = `
	WITH candidates AS (
		SELECT id
		FROM webhook_delivery
		WHERE status = ?
		  AND "nextAttemptAt" <= transaction_timestamp()
		  AND ("lockedUntil" IS NULL OR "lockedUntil" <= transaction_timestamp())
		ORDER BY "nextAttemptAt" ASC, id ASC
		FOR UPDATE SKIP LOCKED
		LIMIT ?
	)
	UPDATE webhook_delivery AS delivery
	SET "lockId" = ?,
		"lockedUntil" = transaction_timestamp() + make_interval(secs => ?),
		"updatedAt" = transaction_timestamp()
	FROM candidates
	WHERE delivery.id = candidates.id
	RETURNING delivery.id`;

const RELEASE_AFTER_FAILURE_SQL = `
	UPDATE webhook_delivery
	SET "lockId" = NULL,
		"lockedUntil" = transaction_timestamp() + make_interval(secs => ?),
		"updatedAt" = transaction_timestamp()
	WHERE id = ? AND "lockId" = ?`;

const MARK_ENDPOINT_FAILING_SQL = `
	UPDATE webhook_endpoint
	SET "failingSince" = COALESCE("failingSince", ?),
		"updatedAt" = ?
	WHERE id = ?`;

const DISABLE_FAILING_ENDPOINT_SQL = `
	UPDATE webhook_endpoint
	SET enabled = false,
		"disabledReason" = ?,
		"disabledAt" = ?,
		"disabledNoticeSentAt" = NULL,
		"updatedAt" = ?
	WHERE id = ?
	  AND enabled
	  AND "failingSince" <= ?`;

export async function claimDueWebhookDeliveries(
	manager: EntityManager,
	params: Readonly<{ batchSize: number; lockId: string; leaseSeconds: number }>
): Promise<string[]> {
	const rows = await manager.execute<{ id: string }[]>(CLAIM_SQL, [
		WebhookDeliveryStatus.PENDING,
		params.batchSize,
		params.lockId,
		params.leaseSeconds,
	]);
	return rows.map(({ id }) => id);
}

export async function releaseWebhookDeliveryAfterFailure(
	manager: EntityManager,
	params: Readonly<{
		deliveryId: string;
		lockId: string;
		backoffSeconds: number;
	}>
): Promise<void> {
	await manager.execute(RELEASE_AFTER_FAILURE_SQL, [
		params.backoffSeconds,
		params.deliveryId,
		params.lockId,
	]);
}

export async function recordWebhookEndpointFailure(
	manager: EntityManager,
	params: Readonly<{ endpointId: string; now: Date; failingSinceCutoff: Date }>
): Promise<void> {
	await manager.execute(MARK_ENDPOINT_FAILING_SQL, [
		params.now,
		params.now,
		params.endpointId,
	]);
	await manager.execute(DISABLE_FAILING_ENDPOINT_SQL, [
		WebhookEndpointDisabledReason.FAILING,
		params.now,
		params.now,
		params.endpointId,
		params.failingSinceCutoff,
	]);
}
