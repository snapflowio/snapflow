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
import {
	deliveryAttemptShape,
	deliveryProgress,
	deliveryProgressShape,
} from '../../delivery/dto/delivery.dto';
import { DeliveryAttemptTrigger } from '../../delivery/enums/delivery-attempt-trigger.enum';
import type { DeliveryKind } from '../../delivery/enums/delivery-kind.enum';
import { DeliveryStatus } from '../../delivery/enums/delivery-status.enum';
import type { DeliveryRecord } from '../../delivery/types/delivery.types';
import { webhookEventTypeSchema } from '../enums/webhook-event-type.enum';

const webhookDeliveryStatusSchema = contract(
	'WebhookDeliveryStatus',
	z.enum(DeliveryStatus)
);

const webhookAttemptTriggerSchema = contract(
	'WebhookAttemptTrigger',
	z.enum(DeliveryAttemptTrigger)
);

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
		...deliveryProgressShape,
	})
);

export type WebhookDeliveryDto = z.input<typeof webhookDeliverySchema>;

export function toWebhookDeliveryDto({
	targetId,
	delivery,
	message,
}: DeliveryRecord<DeliveryKind.WEBHOOK>): WebhookDeliveryDto {
	return {
		id: delivery.id,
		endpointId: targetId,
		messageId: message.id,
		eventType: message.type,
		payload: message.payload,
		status: delivery.status,
		...deliveryProgress(delivery),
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
		...deliveryAttemptShape,
		trigger: webhookAttemptTriggerSchema,
	})
);

export type WebhookDeliveryAttemptDto = z.input<
	typeof webhookDeliveryAttemptSchema
>;
