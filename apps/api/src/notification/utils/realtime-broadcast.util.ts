/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { REALTIME_TOPIC } from '@snapflow/schemas/notification/constants/realtime.constants';
import {
	LOG_SOURCE_REALTIME_RESOURCE,
	REALTIME_TOPIC_RESOURCE,
	type RealtimeResource,
} from '../constants/notification.constants';
import { REALTIME_BROADCAST_OUTBOX_TOPIC } from '../constants/realtime-outbox.constants';
import { RealtimeOutboxEvent } from '../entities/realtime-outbox-event.entity';
import type {
	RealtimeBroadcast,
	RealtimeBroadcastOutboxPayload,
} from '../types/realtime-broadcast.types';

export function realtimeBroadcast(
	organizationId: string,
	broadcast: RealtimeBroadcast
): RealtimeBroadcastOutboxPayload {
	return { topic: REALTIME_BROADCAST_OUTBOX_TOPIC, organizationId, broadcast };
}

export function realtimeBroadcastResource(
	broadcast: RealtimeBroadcast
): RealtimeResource {
	if (broadcast.topic !== REALTIME_TOPIC.LOG_APPENDED) {
		return REALTIME_TOPIC_RESOURCE[broadcast.topic];
	}
	return broadcast.data.serviceId
		? REALTIME_TOPIC_RESOURCE[REALTIME_TOPIC.SERVICE_UPDATED]
		: LOG_SOURCE_REALTIME_RESOURCE[broadcast.data.sourceKind];
}

export async function enqueueRealtimeBroadcasts(
	manager: EntityManager,
	organizationId: string,
	broadcasts: readonly RealtimeBroadcast[]
): Promise<void> {
	if (broadcasts.length === 0) return;
	await manager.insertMany(
		broadcasts.map(
			(broadcast) =>
				new RealtimeOutboxEvent(realtimeBroadcast(organizationId, broadcast))
		)
	);
}
