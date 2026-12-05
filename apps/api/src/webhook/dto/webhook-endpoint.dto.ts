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
import {
	WEBHOOK_LIMITS,
	WEBHOOK_URL_PROTOCOL_PATTERN,
} from '../constants/webhook.constants';
import type { WebhookEndpoint } from '../entities/webhook-endpoint.entity';
import { webhookEndpointDisabledReasonSchema } from '../enums/webhook-endpoint-disabled-reason.enum';
import { webhookSubscribableEventTypeSchema } from '../enums/webhook-event-type.enum';

const webhookEndpointFields = z.strictObject({
	url: z
		.url({ protocol: WEBHOOK_URL_PROTOCOL_PATTERN })
		.max(WEBHOOK_LIMITS.URL_MAX_LENGTH)
		.meta({ example: 'https://example.com/webhooks/snapflow' }),
	description: z.string().max(WEBHOOK_LIMITS.DESCRIPTION_MAX_LENGTH).optional(),
	eventTypes: z
		.array(webhookSubscribableEventTypeSchema)
		.min(1)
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
		disabledAt: z.iso.datetime().nullable(),
		failingSince: z.iso.datetime().nullable(),
		lastSucceededAt: z.iso.datetime().nullable(),
		previousSecretExpiresAt: z.iso.datetime().nullable(),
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
		disabledAt: entity.disabledAt?.toISOString() ?? null,
		failingSince: entity.failingSince?.toISOString() ?? null,
		lastSucceededAt: entity.lastSucceededAt?.toISOString() ?? null,
		previousSecretExpiresAt:
			entity.previousSecretExpiresAt?.toISOString() ?? null,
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
