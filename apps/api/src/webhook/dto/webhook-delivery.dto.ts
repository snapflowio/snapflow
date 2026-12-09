/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { cursorPageQueryShape } from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { WEBHOOK_RESPONSE_CLASSES } from '@snapflow/schemas/webhook/constants/webhook.constants';
import * as z from 'zod';
import { cursorPage } from '../../common/dto/cursor-page.dto';
import { nullableInteger } from '../../common/dto/fields/number.field';
import { nullableTimestamp } from '../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../common/utils/time.util';
import type { WebhookDelivery } from '../entities/webhook-delivery.entity';
import type { WebhookDeliveryAttempt } from '../entities/webhook-delivery-attempt.entity';
import type { WebhookMessage } from '../entities/webhook-message.entity';
import { webhookAttemptTriggerSchema } from '../enums/webhook-attempt-trigger.enum';
import { webhookDeliveryStatusSchema } from '../enums/webhook-delivery-status.enum';
import { webhookEventTypeSchema } from '../enums/webhook-event-type.enum';

const webhookResponseClassSchema = contract(
	'WebhookResponseClass',
	z.enum(WEBHOOK_RESPONSE_CLASSES)
);

export const webhookDeliveryQuerySchema = z.strictObject({
	...cursorPageQueryShape,
	status: webhookDeliveryStatusSchema.optional(),
	eventType: webhookEventTypeSchema.optional(),
	responseClass: webhookResponseClassSchema
		.optional()
		.meta({ description: 'HTTP status class of the last response' }),
});

export type WebhookDeliveryQueryDto = z.output<
	typeof webhookDeliveryQuerySchema
>;

export const webhookDeliverySchema = contract(
	'WebhookDelivery',
	z.object({
		id: z.string(),
		endpointId: z.string(),
		messageId: z
			.string()
			.meta({ description: 'Value of the webhook-id header' }),
		eventType: webhookEventTypeSchema,
		payload: z.record(z.string(), z.unknown()),
		status: webhookDeliveryStatusSchema,
		attempts: z.int(),
		nextAttemptAt: nullableTimestamp,
		lastAttemptAt: nullableTimestamp,
		lastResponseStatus: nullableInteger,
		createdAt: z.iso.datetime(),
	})
);

export type WebhookDeliveryDto = z.input<typeof webhookDeliverySchema>;

export function toWebhookDeliveryDto(
	delivery: WebhookDelivery,
	message: WebhookMessage
): WebhookDeliveryDto {
	return {
		id: delivery.id,
		endpointId: delivery.endpointId,
		messageId: message.id,
		eventType: message.eventType,
		payload: message.payload,
		status: delivery.status,
		attempts: delivery.attempts,
		nextAttemptAt: toIsoStringOrNull(delivery.nextAttemptAt),
		lastAttemptAt: toIsoStringOrNull(delivery.lastAttemptAt),
		lastResponseStatus: delivery.lastResponseStatus,
		createdAt: delivery.createdAt.toISOString(),
	};
}

export const webhookDeliveryPageSchema = cursorPage(
	'WebhookDeliveryPage',
	webhookDeliverySchema
);

export type WebhookDeliveryPageDto = z.input<typeof webhookDeliveryPageSchema>;

export const webhookDeliveryAttemptSchema = contract(
	'WebhookDeliveryAttempt',
	z.object({
		id: z.string(),
		trigger: webhookAttemptTriggerSchema,
		succeeded: z.boolean(),
		responseStatus: nullableInteger,
		responseBody: z.string().nullable().meta({
			description: 'Response body truncated to the first 4 KiB',
		}),
		error: z.string().nullable(),
		durationMilliseconds: z.int(),
		createdAt: z.iso.datetime(),
	})
);

export type WebhookDeliveryAttemptDto = z.input<
	typeof webhookDeliveryAttemptSchema
>;

export function toWebhookDeliveryAttemptDto(
	entity: WebhookDeliveryAttempt
): WebhookDeliveryAttemptDto {
	return {
		id: entity.id,
		trigger: entity.trigger,
		succeeded: entity.succeeded,
		responseStatus: entity.responseStatus,
		responseBody: entity.responseBody,
		error: entity.error,
		durationMilliseconds: entity.durationMilliseconds,
		createdAt: entity.createdAt.toISOString(),
	};
}
