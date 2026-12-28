/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { notificationEventSchema } from '@snapflow/schemas/notification-channel/enums/notification-event.enum';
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
import type { NotificationContext } from '../types/notification-content.types';
import { notificationContent } from '../utils/content/notification-content.util';

export const notificationDeliverySchema = contract(
	'NotificationDelivery',
	z.object({
		id: z.string(),
		channelId: z.string(),
		event: notificationEventSchema,
		title: z.string().meta({ description: 'Title of the notification' }),
		summary: z.string().meta({ description: 'What the notification says' }),
		status: contract('NotificationDeliveryStatus', z.enum(DeliveryStatus)),
		...deliveryProgressShape,
	})
);

export type NotificationDeliveryDto = z.input<
	typeof notificationDeliverySchema
>;

export function toNotificationDeliveryDto(
	{ targetId, delivery, message }: DeliveryRecord<DeliveryKind.CHANNEL>,
	context: NotificationContext
): NotificationDeliveryDto {
	const { title, summary } = notificationContent(
		message.payload,
		message.createdAt,
		context
	);
	return {
		id: delivery.id,
		channelId: targetId,
		event: message.type,
		title,
		summary,
		status: delivery.status,
		...deliveryProgress(delivery),
	};
}

export const notificationDeliveryPageSchema = cursorPage(
	'NotificationDeliveryPage',
	notificationDeliverySchema
);

export type NotificationDeliveryPageDto = z.input<
	typeof notificationDeliveryPageSchema
>;

export const notificationDeliveryAttemptSchema = contract(
	'NotificationDeliveryAttempt',
	z.object({
		...deliveryAttemptShape,
		trigger: contract(
			'NotificationDeliveryTrigger',
			z.enum(DeliveryAttemptTrigger)
		),
	})
);

export type NotificationDeliveryAttemptDto = z.input<
	typeof notificationDeliveryAttemptSchema
>;
