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
import { DeliveryAttemptTrigger } from '../enums/delivery-attempt-trigger.enum';
import type { DeliveryKind } from '../enums/delivery-kind.enum';
import { DeliveryStatus } from '../enums/delivery-status.enum';
import type { DeliveryPublication } from '../types/delivery.types';

const publishSql = (targetColumn: string) => `
	WITH message AS (
		INSERT INTO delivery_message (id, kind, "organizationId", type, payload, "deduplicationKey", "createdAt")
		VALUES (gen_random_uuid(), ?, ?, ?, ?::jsonb, ?, transaction_timestamp())
		ON CONFLICT (kind, "organizationId", "deduplicationKey") DO NOTHING
		RETURNING id, kind, "organizationId"
	)
	INSERT INTO delivery (id, kind, "organizationId", "messageId", "${targetColumn}", status, attempts, "nextTrigger", "nextAttemptAt", "createdAt", "updatedAt")
	SELECT gen_random_uuid(), message.kind, message."organizationId", message.id, target.id, ?, 0, ?, transaction_timestamp(), transaction_timestamp(), transaction_timestamp()
	FROM message
	CROSS JOIN unnest(ARRAY[?]::uuid[]) AS target(id)`;

export async function publishDeliveries<Kind extends DeliveryKind>(
	manager: EntityManager,
	publication: DeliveryPublication<Kind>
): Promise<void> {
	const { kind, organizationId, type, payload, deduplicationKey, targetIds } =
		publication;
	if (targetIds.length === 0) return;
	await manager.execute(publishSql(DELIVERY_TARGET_COLUMN[kind]), [
		kind,
		organizationId,
		type,
		JSON.stringify(payload),
		deduplicationKey,
		DeliveryStatus.PENDING,
		DeliveryAttemptTrigger.SCHEDULED,
		[...targetIds],
	]);
}
