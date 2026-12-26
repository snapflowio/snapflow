/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { WebhookEventType } from '../enums/webhook-event-type.enum';

const SUBSCRIBED_ENDPOINTS_SQL = `
	SELECT id
	FROM webhook_endpoint
	WHERE "organizationId" = ?
	  AND enabled
	  AND ?::text = ANY("eventTypes")
	FOR KEY SHARE`;

export async function subscribedEndpointIds(
	manager: EntityManager,
	organizationId: string,
	type: WebhookEventType
): Promise<string[]> {
	const rows = await manager.execute<{ id: string }[]>(
		SUBSCRIBED_ENDPOINTS_SQL,
		[organizationId, type]
	);
	return rows.map(({ id }) => id);
}
