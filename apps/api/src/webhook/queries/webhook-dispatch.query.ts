/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { WebhookEndpoint } from '../entities/webhook-endpoint.entity';
import { WebhookDeliveryStatus } from '../enums/webhook-delivery-status.enum';
import { WebhookEndpointDisabledReason } from '../enums/webhook-endpoint-disabled-reason.enum';

export type DisabledWebhookEndpoint = Pick<
	WebhookEndpoint,
	'id' | 'organizationId' | 'url'
>;

const CLAIM_SQL = `
	WITH due AS (
		SELECT id,
			"endpointId",
			row_number() OVER (
				PARTITION BY "endpointId"
				ORDER BY "nextAttemptAt" ASC, id ASC
			) AS rank
		FROM webhook_delivery
		WHERE status = ?
		  AND "nextAttemptAt" <= transaction_timestamp()
		  AND ("lockedUntil" IS NULL OR "lockedUntil" <= transaction_timestamp())
	),
	leased AS (
		SELECT "endpointId", count(*) AS "inFlight"
		FROM webhook_delivery
		WHERE status = ?
		  AND "lockId" IS NOT NULL
		  AND "lockedUntil" > transaction_timestamp()
		GROUP BY "endpointId"
	),
	candidates AS (
		SELECT delivery.id
		FROM webhook_delivery AS delivery
		JOIN due ON due.id = delivery.id
		LEFT JOIN leased ON leased."endpointId" = due."endpointId"
		WHERE delivery.status = ?
		  AND delivery."nextAttemptAt" <= transaction_timestamp()
		  AND (delivery."lockedUntil" IS NULL OR delivery."lockedUntil" <= transaction_timestamp())
		  AND due.rank + COALESCE(leased."inFlight", 0) <= ?
		ORDER BY delivery."nextAttemptAt" ASC, delivery.id ASC
		FOR UPDATE OF delivery SKIP LOCKED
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
		"lockedUntil" = CASE WHEN attempts + 1 >= ? THEN NULL ELSE transaction_timestamp() + make_interval(secs => ?) END,
		attempts = attempts + 1,
		status = CASE WHEN attempts + 1 >= ? THEN ? ELSE status END,
		"nextAttemptAt" = CASE WHEN attempts + 1 >= ? THEN NULL ELSE "nextAttemptAt" END,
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
		"updatedAt" = ?
	WHERE id = ?
	  AND enabled
	  AND "failingSince" <= ?
	RETURNING id, "organizationId", url`;

export async function claimDueWebhookDeliveries(
	manager: EntityManager,
	params: Readonly<{
		batchSize: number;
		perEndpointLimit: number;
		lockId: string;
		leaseSeconds: number;
	}>
): Promise<string[]> {
	const rows = await manager.execute<{ id: string }[]>(CLAIM_SQL, [
		WebhookDeliveryStatus.PENDING,
		WebhookDeliveryStatus.PENDING,
		WebhookDeliveryStatus.PENDING,
		params.perEndpointLimit,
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
		maximumAttempts: number;
	}>
): Promise<void> {
	await manager.execute(RELEASE_AFTER_FAILURE_SQL, [
		params.maximumAttempts,
		params.backoffSeconds,
		params.maximumAttempts,
		WebhookDeliveryStatus.FAILED,
		params.maximumAttempts,
		params.deliveryId,
		params.lockId,
	]);
}

export async function recordWebhookEndpointFailure(
	manager: EntityManager,
	params: Readonly<{ endpointId: string; now: Date; failingSinceCutoff: Date }>
): Promise<DisabledWebhookEndpoint | null> {
	await manager.execute(MARK_ENDPOINT_FAILING_SQL, [
		params.now,
		params.now,
		params.endpointId,
	]);
	const [disabled] = await manager.execute<DisabledWebhookEndpoint[]>(
		DISABLE_FAILING_ENDPOINT_SQL,
		[
			WebhookEndpointDisabledReason.FAILING,
			params.now,
			params.now,
			params.endpointId,
			params.failingSinceCutoff,
		]
	);
	return disabled ?? null;
}
