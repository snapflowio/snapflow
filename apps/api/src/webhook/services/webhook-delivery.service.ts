/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import {
	ConflictException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import type { CursorPage } from '../../common/dto/cursor-page.dto';
import { toDeliveryAttemptDto } from '../../delivery/dto/delivery.dto';
import { DeliveryKind } from '../../delivery/enums/delivery-kind.enum';
import { DeliveryLogService } from '../../delivery/services/delivery-log.service';
import type { DeliveryTargetReference } from '../../delivery/types/delivery.types';
import { WEBHOOK_PROBLEM_CODE } from '../constants/webhook.constants';
import {
	toWebhookDeliveryDto,
	type WebhookDeliveryAttemptDto,
	type WebhookDeliveryDto,
	type WebhookDeliveryQueryDto,
} from '../dto/webhook-delivery.dto';
import { webhookDeliveryFilter } from '../queries/webhook-delivery-filter.query';
import { WebhookEndpointService } from './webhook-endpoint.service';

@Injectable()
export class WebhookDeliveryService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly endpoints: WebhookEndpointService,
		private readonly deliveries: DeliveryLogService
	) {}

	async list(
		organizationId: string,
		endpointId: string,
		query: WebhookDeliveryQueryDto
	): Promise<CursorPage<WebhookDeliveryDto>> {
		await this.endpoints.requireEndpoint(
			this.entityManager,
			organizationId,
			endpointId
		);
		const page = await this.deliveries.list(
			endpointReference(organizationId, endpointId),
			query,
			webhookDeliveryFilter(query)
		);
		return { ...page, items: page.items.map(toWebhookDeliveryDto) };
	}

	async attempts(
		organizationId: string,
		endpointId: string,
		deliveryId: string
	): Promise<WebhookDeliveryAttemptDto[]> {
		const attempts = await this.deliveries.attempts(
			endpointReference(organizationId, endpointId),
			deliveryId
		);
		if (!attempts) throw deliveryNotFound();
		return attempts.map(toDeliveryAttemptDto);
	}

	async resend(
		organizationId: string,
		endpointId: string,
		deliveryId: string
	): Promise<WebhookDeliveryDto> {
		const resend = await this.deliveries.resend(
			endpointReference(organizationId, endpointId),
			deliveryId
		);
		switch (resend.outcome) {
			case 'queued':
				return toWebhookDeliveryDto(resend.record);
			case 'not_found':
				throw deliveryNotFound();
			case 'in_flight':
				throw new ConflictException({
					code: WEBHOOK_PROBLEM_CODE.DELIVERY_IN_FLIGHT,
					message: 'This delivery is being attempted right now',
				});
		}
	}
}

function endpointReference(
	organizationId: string,
	endpointId: string
): DeliveryTargetReference<DeliveryKind.WEBHOOK> {
	return { kind: DeliveryKind.WEBHOOK, organizationId, id: endpointId };
}

function deliveryNotFound(): NotFoundException {
	return new NotFoundException({
		code: WEBHOOK_PROBLEM_CODE.DELIVERY_NOT_FOUND,
		message: 'Webhook delivery not found',
	});
}
