/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { insertWebhookPublication } from '../queries/webhook-publish.query';
import type {
	WebhookPayload,
	WebhookPublication,
} from '../types/webhook-payload.types';

export async function webhookPayload(
	manager: EntityManager,
	publication: Pick<WebhookPublication, 'type' | 'data'>
): Promise<WebhookPayload> {
	return {
		type: publication.type,
		timestamp: (await databaseNow(manager)).toISOString(),
		data: publication.data,
	};
}

export async function publishWebhook(
	manager: EntityManager,
	publication: WebhookPublication
): Promise<void> {
	const payload = await webhookPayload(manager, publication);
	await insertWebhookPublication(manager, {
		organizationId: publication.organizationId,
		type: publication.type,
		payload,
		deduplicationKey: publication.deduplicationKey,
	});
}
