/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { DeliveryKind } from '../../delivery/enums/delivery-kind.enum';
import { publishDeliveries } from '../../delivery/queries/delivery-publish.query';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { subscribedEndpointIds } from '../queries/webhook-subscription.query';
import type {
	WebhookPayload,
	WebhookPublication,
} from '../types/webhook-payload.types';

export async function webhookPayload(
	manager: EntityManager,
	{ type, data }: Pick<WebhookPublication, 'type' | 'data'>
): Promise<WebhookPayload> {
	return { type, timestamp: (await databaseNow(manager)).toISOString(), data };
}

export async function publishWebhook(
	manager: EntityManager,
	publication: WebhookPublication
): Promise<void> {
	const { organizationId, type, deduplicationKey } = publication;
	const targetIds = await subscribedEndpointIds(manager, organizationId, type);
	if (targetIds.length === 0) return;
	await publishDeliveries(manager, {
		kind: DeliveryKind.WEBHOOK,
		organizationId,
		type,
		payload: await webhookPayload(manager, publication),
		deduplicationKey,
		targetIds,
	});
}
