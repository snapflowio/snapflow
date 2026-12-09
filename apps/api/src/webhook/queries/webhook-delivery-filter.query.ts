/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type ObjectQuery, raw } from '@mikro-orm/core';
import {
	WEBHOOK_NO_RESPONSE_CLASS,
	WEBHOOK_RESPONSE_STATUS_RANGES,
	type WebhookResponseClass,
} from '@snapflow/schemas/webhook/constants/webhook.constants';
import type { WebhookDeliveryQueryDto } from '../dto/webhook-delivery.dto';
import type { WebhookDelivery } from '../entities/webhook-delivery.entity';
import type { WebhookEventType } from '../enums/webhook-event-type.enum';

function eventTypeFilter(
	eventType: WebhookEventType
): ObjectQuery<WebhookDelivery> {
	return {
		[raw(
			(alias: string) => `EXISTS (
	SELECT 1
	FROM "webhook_message" message
	WHERE message.id = ${alias}."messageId"
	  AND message."organizationId" = ${alias}."organizationId"
	  AND message."eventType" = ?
)`,
			[eventType]
		)]: true,
	};
}

function responseClassFilter(
	responseClass: WebhookResponseClass
): ObjectQuery<WebhookDelivery> {
	if (responseClass === WEBHOOK_NO_RESPONSE_CLASS) {
		return { lastResponseStatus: null };
	}
	const { minimum, below } = WEBHOOK_RESPONSE_STATUS_RANGES[responseClass];
	return { lastResponseStatus: { $gte: minimum, $lt: below } };
}

export function webhookDeliveryFilter(
	query: WebhookDeliveryQueryDto
): ObjectQuery<WebhookDelivery> {
	return {
		...(query.status ? { status: query.status } : {}),
		...(query.responseClass ? responseClassFilter(query.responseClass) : {}),
		...(query.eventType ? eventTypeFilter(query.eventType) : {}),
	};
}
