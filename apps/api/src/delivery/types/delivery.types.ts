/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { NotificationEvent } from '@snapflow/schemas/notification-channel/enums/notification-event.enum';
import type { NoticeEmailPayload } from '../../notification/types/notice-email.types';
import type { NotificationPayload } from '../../notification-channel/schemas/notification-payload.schema';
import type { WebhookEventType } from '../../webhook/enums/webhook-event-type.enum';
import type { WebhookPayload } from '../../webhook/types/webhook-payload.types';
import type { Delivery } from '../entities/delivery.entity';
import type { DeliveryMessage } from '../entities/delivery-message.entity';
import type { DeliveryKind } from '../enums/delivery-kind.enum';

export interface DeliveryPayloads {
	[DeliveryKind.WEBHOOK]: WebhookPayload;
	[DeliveryKind.CHANNEL]: NotificationPayload;
	[DeliveryKind.EMAIL]: NoticeEmailPayload;
}

export interface DeliveryMessageTypes {
	[DeliveryKind.WEBHOOK]: WebhookEventType;
	[DeliveryKind.CHANNEL]: NotificationEvent;
	[DeliveryKind.EMAIL]: NoticeEmailPayload['category'];
}

export type DeliveryMessageOf<Kind extends DeliveryKind> = DeliveryMessage & {
	kind: Kind;
	type: DeliveryMessageTypes[Kind];
	payload: DeliveryPayloads[Kind];
};

export interface DeliveryPublication<Kind extends DeliveryKind> {
	kind: Kind;
	organizationId: string;
	type: DeliveryMessageTypes[Kind];
	payload: DeliveryPayloads[Kind];
	deduplicationKey: string;
	targetIds: readonly string[];
}

export interface DeliveryTargetReference<Kind extends DeliveryKind> {
	kind: Kind;
	organizationId: string;
	id: string;
}

export interface DeliveryRecord<Kind extends DeliveryKind> {
	targetId: string;
	delivery: Delivery;
	message: DeliveryMessageOf<Kind>;
}

export interface DeliveryRequest<Kind extends DeliveryKind> {
	manager: EntityManager;
	message: DeliveryMessageOf<Kind>;
	targetId: string;
	idempotencyKey: string;
}

export interface DeliveryResult {
	succeeded: boolean;
	retryable: boolean;
	responseStatus: number | null;
	responseBody: string | null;
	error: string | null;
}

export interface DeliverySender<Kind extends DeliveryKind> {
	readonly kind: Kind;
	readonly leaseSeconds: number;
	readonly maximumAttempts: number;
	send(request: DeliveryRequest<Kind>): Promise<DeliveryResult>;
}
