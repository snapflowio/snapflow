/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import { WEBHOOK_HEADER } from '@snapflow/schemas/webhook/constants/webhook.constants';
import { DELIVERY_MAXIMUM_ATTEMPTS } from '../../delivery/constants/delivery.constants';
import { DeliveryKind } from '../../delivery/enums/delivery-kind.enum';
import type {
	DeliveryRequest,
	DeliveryResult,
	DeliverySender,
} from '../../delivery/types/delivery.types';
import { httpDeliveryResult } from '../../delivery/utils/delivery-outcome.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { OutboxHttpClientService } from '../../infra/outbox/services/outbox-http-client.service';
import {
	WEBHOOK_CONTENT_TYPE,
	WEBHOOK_USER_AGENT,
} from '../constants/webhook.constants';
import { WebhookEndpoint } from '../entities/webhook-endpoint.entity';
import { WebhookSecretService } from './webhook-secret.service';

@Injectable()
export class WebhookSenderService
	implements DeliverySender<DeliveryKind.WEBHOOK>
{
	readonly kind = DeliveryKind.WEBHOOK;
	readonly maximumAttempts = DELIVERY_MAXIMUM_ATTEMPTS;

	constructor(
		private readonly http: OutboxHttpClientService,
		private readonly secrets: WebhookSecretService
	) {}

	get leaseSeconds(): number {
		return this.http.leaseSeconds;
	}

	async send({
		manager,
		message,
		targetId,
	}: DeliveryRequest<DeliveryKind.WEBHOOK>): Promise<DeliveryResult> {
		const endpoint = await manager.findOneOrFail(
			WebhookEndpoint,
			{ id: targetId },
			{ populate: ['encryptedSecret', 'previousEncryptedSecret'] }
		);
		const body = JSON.stringify(message.payload);
		const timestamp = await databaseNow(manager);
		return httpDeliveryResult(
			await this.http.post(
				endpoint.url,
				{
					[WEBHOOK_HEADER.ID]: message.id,
					[WEBHOOK_HEADER.TIMESTAMP]: String(
						Math.floor(timestamp.getTime() / MILLISECONDS_PER_SECOND)
					),
					[WEBHOOK_HEADER.SIGNATURE]: this.secrets.sign(endpoint, {
						messageId: message.id,
						timestamp,
						body,
					}),
					[WEBHOOK_HEADER.CONTENT_TYPE]: WEBHOOK_CONTENT_TYPE,
					[WEBHOOK_HEADER.USER_AGENT]: WEBHOOK_USER_AGENT,
				},
				body
			)
		);
	}
}
