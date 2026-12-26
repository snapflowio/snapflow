/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { DeliveryKind } from '../../delivery/enums/delivery-kind.enum';
import { publishDeliveries } from '../../delivery/queries/delivery-publish.query';
import { NOTIFICATION_DEDUPLICATION_SEPARATOR } from '../constants/notification-channel.constants';
import type { NotificationTriggeredEvent } from '../events/notification-triggered.event';
import { subscribedChannelIds } from '../queries/subscribed-channel.query';
import { notificationPayloadSchema } from '../schemas/notification-payload.schema';

export function notificationKey(
	...parts: readonly (string | number)[]
): string {
	return parts.join(NOTIFICATION_DEDUPLICATION_SEPARATOR);
}

export async function enqueueNotification({
	manager,
	organizationId,
	payload,
	deduplicationKey,
}: NotificationTriggeredEvent): Promise<void> {
	const parsed = notificationPayloadSchema.parse(payload);
	await publishDeliveries(manager, {
		kind: DeliveryKind.CHANNEL,
		organizationId,
		type: parsed.event,
		payload: parsed,
		deduplicationKey: notificationKey(parsed.event, deduplicationKey),
		targetIds: await subscribedChannelIds(
			manager,
			organizationId,
			parsed.event
		),
	});
}
