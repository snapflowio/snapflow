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

const PRUNE_MESSAGES_SQL = `
	DELETE FROM webhook_message
	WHERE id IN (
		SELECT message.id
		FROM webhook_message message
		WHERE message."createdAt" < ?
		  AND NOT EXISTS (
			SELECT 1
			FROM webhook_delivery delivery
			WHERE delivery."messageId" = message.id
			  AND delivery.status = ?
		  )
		ORDER BY message."createdAt" ASC
		LIMIT ?
	)
	RETURNING id`;

const CLAIM_DISABLED_NOTICES_SQL = `
	WITH candidates AS (
		SELECT id
		FROM webhook_endpoint
		WHERE "disabledReason" = ?
		  AND "disabledNoticeSentAt" IS NULL
		ORDER BY "disabledAt" ASC
		FOR UPDATE SKIP LOCKED
		LIMIT ?
	)
	UPDATE webhook_endpoint AS endpoint
	SET "disabledNoticeSentAt" = transaction_timestamp()
	FROM candidates
	WHERE endpoint.id = candidates.id
	RETURNING endpoint.id, endpoint."organizationId", endpoint.url, endpoint."disabledAt"`;

const RELEASE_DISABLED_NOTICE_SQL = `
	UPDATE webhook_endpoint
	SET "disabledNoticeSentAt" = NULL
	WHERE id = ? AND "disabledReason" = ?`;

export type DisabledWebhookEndpoint = Readonly<{
	id: string;
	organizationId: string;
	url: string;
	disabledAt: Date;
}>;

export async function pruneWebhookMessages(
	manager: EntityManager,
	params: Readonly<{ createdBefore: Date; batchSize: number }>
): Promise<number> {
	const removed = await manager.execute<{ id: string }[]>(PRUNE_MESSAGES_SQL, [
		params.createdBefore,
		WebhookDeliveryStatus.PENDING,
		params.batchSize,
	]);
	return removed.length;
}

export function claimDisabledEndpointNotices(
	manager: EntityManager,
	batchSize: number
): Promise<DisabledWebhookEndpoint[]> {
	return manager.execute<DisabledWebhookEndpoint[]>(
		CLAIM_DISABLED_NOTICES_SQL,
		[WebhookEndpointDisabledReason.FAILING, batchSize]
	);
}

export async function releaseDisabledEndpointNotice(
	manager: EntityManager,
	endpointId: string
): Promise<void> {
	await manager.execute(RELEASE_DISABLED_NOTICE_SQL, [
		endpointId,
		WebhookEndpointDisabledReason.FAILING,
	]);
}
