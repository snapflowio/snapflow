/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { NotificationEvent } from '@snapflow/schemas/notification-channel/enums/notification-event.enum';

const subscribedChannelsSql = (event: NotificationEvent) => `
	SELECT id
	FROM notification_channel
	WHERE "organizationId" = ?
	  AND enabled
	  AND "${event}"
	FOR KEY SHARE`;

export async function subscribedChannelIds(
	manager: EntityManager,
	organizationId: string,
	event: NotificationEvent
): Promise<string[]> {
	const rows = await manager.execute<{ id: string }[]>(
		subscribedChannelsSql(event),
		[organizationId]
	);
	return rows.map(({ id }) => id);
}
