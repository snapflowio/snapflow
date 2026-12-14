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
