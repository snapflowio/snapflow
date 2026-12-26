/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { uniqueItems } from '@snapflow/schemas/common/refinements/unique-items.refinement';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { cursorPage } from '../../common/dto/cursor-page.dto';
import { nullableTimestamp } from '../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../common/utils/time.util';
import { DeliveryTargetDisabledReason } from '../../delivery/enums/delivery-target-disabled-reason.enum';
import { WEBHOOK_LIMITS } from '../constants/webhook.constants';
import type { WebhookEndpoint } from '../entities/webhook-endpoint.entity';
import { webhookSubscribableEventTypeSchema } from '../enums/webhook-event-type.enum';

const webhookEndpointDisabledReasonSchema = contract(
	'WebhookEndpointDisabledReason',
	z.enum(DeliveryTargetDisabledReason)
);

const webhookEndpointFields = z.strictObject({
	url: z
		.url()
		.max(WEBHOOK_LIMITS.URL_MAX_LENGTH)
		.meta({ example: 'https://example.com/webhooks/snapflow' }),
	description: z.string().max(WEBHOOK_LIMITS.DESCRIPTION_MAX_LENGTH).optional(),
	eventTypes: z
		.array(webhookSubscribableEventTypeSchema)
		.nonempty()
		.check(uniqueItems),
});

export const createWebhookEndpointSchema = contract(
	'CreateWebhookEndpoint',
	webhookEndpointFields
);

export type CreateWebhookEndpointDto = z.output<
	typeof createWebhookEndpointSchema
>;

export const updateWebhookEndpointSchema = contract(
	'UpdateWebhookEndpoint',
	webhookEndpointFields.extend({ enabled: z.boolean() }).partial()
);

export type UpdateWebhookEndpointDto = z.output<
	typeof updateWebhookEndpointSchema
>;

export const webhookEndpointSchema = contract(
	'WebhookEndpoint',
	z.object({
		id: z.string(),
		url: z.string(),
		description: z.string().nullable(),
		eventTypes: z.array(webhookSubscribableEventTypeSchema),
		enabled: z.boolean(),
		disabledReason: webhookEndpointDisabledReasonSchema.nullable(),
		disabledAt: nullableTimestamp,
		failingSince: nullableTimestamp,
		lastSucceededAt: nullableTimestamp,
		previousSecretExpiresAt: nullableTimestamp,
		createdAt: z.iso.datetime(),
		updatedAt: z.iso.datetime(),
	})
);

export type WebhookEndpointDto = z.input<typeof webhookEndpointSchema>;

export function toWebhookEndpointDto(
	entity: WebhookEndpoint
): WebhookEndpointDto {
	return {
		id: entity.id,
		url: entity.url,
		description: entity.description,
		eventTypes: entity.eventTypes,
		enabled: entity.enabled,
		disabledReason: entity.disabledReason,
		disabledAt: toIsoStringOrNull(entity.disabledAt),
		failingSince: toIsoStringOrNull(entity.failingSince),
		lastSucceededAt: toIsoStringOrNull(entity.lastSucceededAt),
		previousSecretExpiresAt: toIsoStringOrNull(entity.previousSecretExpiresAt),
		createdAt: entity.createdAt.toISOString(),
		updatedAt: entity.updatedAt.toISOString(),
	};
}

export const webhookEndpointSecretSchema = contract(
	'WebhookEndpointSecret',
	z.object({
		endpoint: webhookEndpointSchema,
		secret: z.string().meta({
			description:
				'Standard Webhooks signing secret (whsec_ prefix). It is only returned once.',
		}),
	})
);

export type WebhookEndpointSecretDto = z.input<
	typeof webhookEndpointSecretSchema
>;

export const webhookEndpointPageSchema = cursorPage(
	'WebhookEndpointPage',
	webhookEndpointSchema
);

export type WebhookEndpointPageDto = z.input<typeof webhookEndpointPageSchema>;
