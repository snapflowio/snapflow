/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { LockMode } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import {
	BadRequestException,
	ConflictException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import { WEBHOOK_ENDPOINT_CREATION_LOCK_NAMESPACE } from '../../common/constants/advisory-lock.constants';
import type { CursorPage } from '../../common/dto/cursor-page.dto';
import { findCursorPage } from '../../common/utils/pagination/cursor-page.util';
import { addSeconds } from '../../common/utils/time.util';
import { Delivery } from '../../delivery/entities/delivery.entity';
import { DeliveryMessage } from '../../delivery/entities/delivery-message.entity';
import { DeliveryAttemptTrigger } from '../../delivery/enums/delivery-attempt-trigger.enum';
import { DeliveryKind } from '../../delivery/enums/delivery-kind.enum';
import { DeliveryStatus } from '../../delivery/enums/delivery-status.enum';
import {
	clearDeliveryTargetFailure,
	setDeliveryTargetEnabled,
} from '../../delivery/utils/delivery-target.util';
import { lockAdvisoryKey } from '../../infra/database/utils/advisory-lock.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { OutboundDestinationError } from '../../infra/outbound/exceptions/outbound-destination.exception';
import { OutboxHttpClientService } from '../../infra/outbox/services/outbox-http-client.service';
import {
	WEBHOOK_LIMITS,
	WEBHOOK_PROBLEM_CODE,
	WEBHOOK_SECRET_ROTATION_GRACE_SECONDS,
	WEBHOOK_SECRET_VERSION_INITIAL,
} from '../constants/webhook.constants';
import {
	toWebhookDeliveryDto,
	type WebhookDeliveryDto,
} from '../dto/webhook-delivery.dto';
import {
	type CreateWebhookEndpointDto,
	toWebhookEndpointDto,
	type UpdateWebhookEndpointDto,
	type WebhookEndpointDto,
	type WebhookEndpointSecretDto,
} from '../dto/webhook-endpoint.dto';
import { WebhookEndpoint } from '../entities/webhook-endpoint.entity';
import { WebhookEventType } from '../enums/webhook-event-type.enum';
import { webhookPayload } from '../utils/webhook-publish.util';
import { WebhookSecretService } from './webhook-secret.service';

@Injectable()
export class WebhookEndpointService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly secrets: WebhookSecretService,
		private readonly http: OutboxHttpClientService
	) {}

	async list(
		organizationId: string,
		limit: number,
		cursor?: string
	): Promise<CursorPage<WebhookEndpointDto>> {
		const page = await findCursorPage(this.entityManager, WebhookEndpoint, {
			where: { organizationId },
			orderBy: { createdAt: 'DESC', id: 'DESC' },
			limit,
			cursor,
		});
		return { ...page, items: page.items.map(toWebhookEndpointDto) };
	}

	async get(
		organizationId: string,
		endpointId: string
	): Promise<WebhookEndpointDto> {
		return toWebhookEndpointDto(
			await this.requireEndpoint(this.entityManager, organizationId, endpointId)
		);
	}

	async create(
		organizationId: string,
		input: CreateWebhookEndpointDto
	): Promise<WebhookEndpointSecretDto> {
		const url = await this.validatedUrl(input.url);
		return this.entityManager.fork().transactional(async (manager) => {
			await lockAdvisoryKey(
				manager,
				organizationId,
				WEBHOOK_ENDPOINT_CREATION_LOCK_NAMESPACE
			);
			const existing = await manager.count(WebhookEndpoint, {
				organizationId,
			});
			if (existing >= WEBHOOK_LIMITS.ENDPOINTS_PER_ORGANIZATION) {
				throw new ConflictException({
					code: WEBHOOK_PROBLEM_CODE.ENDPOINT_LIMIT_REACHED,
					message: `An organization can have at most ${WEBHOOK_LIMITS.ENDPOINTS_PER_ORGANIZATION} webhook endpoints`,
				});
			}
			const now = await databaseNow(manager);
			const id = randomUUID();
			const secret = this.secrets.generate();
			const endpoint = manager.create(WebhookEndpoint, {
				id,
				organizationId,
				url,
				description: input.description?.trim() || null,
				eventTypes: input.eventTypes,
				secretVersion: WEBHOOK_SECRET_VERSION_INITIAL,
				encryptedSecret: this.secrets.encrypt(
					{ id, organizationId },
					WEBHOOK_SECRET_VERSION_INITIAL,
					secret
				),
				previousEncryptedSecret: null,
				previousSecretExpiresAt: null,
				createdAt: now,
				updatedAt: now,
			});
			await manager.flush();
			return { endpoint: toWebhookEndpointDto(endpoint), secret };
		});
	}

	async update(
		organizationId: string,
		endpointId: string,
		input: UpdateWebhookEndpointDto
	): Promise<WebhookEndpointDto> {
		const url =
			input.url === undefined ? undefined : await this.validatedUrl(input.url);
		return this.entityManager.fork().transactional(async (manager) => {
			const endpoint = await this.requireEndpoint(
				manager,
				organizationId,
				endpointId
			);
			const now = await databaseNow(manager);
			if (url !== undefined && url !== endpoint.url) {
				endpoint.url = url;
				clearDeliveryTargetFailure(endpoint);
			}
			if (input.description !== undefined) {
				endpoint.description = input.description.trim() || null;
			}
			if (input.eventTypes !== undefined)
				endpoint.eventTypes = input.eventTypes;
			if (input.enabled !== undefined) {
				setDeliveryTargetEnabled(endpoint, input.enabled, now);
			}
			endpoint.updatedAt = now;
			return toWebhookEndpointDto(endpoint);
		});
	}

	async delete(organizationId: string, endpointId: string): Promise<void> {
		const deleted = await this.entityManager
			.fork()
			.nativeDelete(WebhookEndpoint, { id: endpointId, organizationId });
		if (deleted === 0) throw this.endpointNotFound();
	}

	rotateSecret(
		organizationId: string,
		endpointId: string
	): Promise<WebhookEndpointSecretDto> {
		return this.entityManager.fork().transactional(async (manager) => {
			const endpoint = await this.requireEndpoint(
				manager,
				organizationId,
				endpointId,
				true
			);
			const now = await databaseNow(manager);
			const secret = this.secrets.generate();
			const version = endpoint.secretVersion + 1;
			manager.assign(endpoint, {
				previousEncryptedSecret: endpoint.encryptedSecret,
				previousSecretExpiresAt: addSeconds(
					now,
					WEBHOOK_SECRET_ROTATION_GRACE_SECONDS
				),
				secretVersion: version,
				encryptedSecret: this.secrets.encrypt(endpoint, version, secret),
				updatedAt: now,
			});
			return { endpoint: toWebhookEndpointDto(endpoint), secret };
		});
	}

	sendTest(
		organizationId: string,
		endpointId: string
	): Promise<WebhookDeliveryDto> {
		return this.entityManager.fork().transactional(async (manager) => {
			const endpoint = await this.requireEndpoint(
				manager,
				organizationId,
				endpointId
			);
			if (!endpoint.enabled) {
				throw new ConflictException({
					code: WEBHOOK_PROBLEM_CODE.ENDPOINT_DISABLED,
					message: 'Enable the endpoint before sending a test event',
				});
			}
			const now = await databaseNow(manager);
			const messageId = randomUUID();
			const message = manager.create(DeliveryMessage, {
				id: messageId,
				kind: DeliveryKind.WEBHOOK,
				organizationId,
				type: WebhookEventType.WEBHOOK_TEST,
				payload: await webhookPayload(manager, {
					type: WebhookEventType.WEBHOOK_TEST,
					data: { endpointId },
				}),
				deduplicationKey: messageId,
				createdAt: now,
			});
			const delivery = manager.create(Delivery, {
				id: randomUUID(),
				kind: DeliveryKind.WEBHOOK,
				organizationId,
				endpointId,
				channelId: null,
				userId: null,
				messageId,
				status: DeliveryStatus.PENDING,
				attempts: 0,
				nextTrigger: DeliveryAttemptTrigger.MANUAL,
				nextAttemptAt: now,
				lockId: null,
				lockedUntil: null,
				lastAttemptAt: null,
				lastResponseStatus: null,
				createdAt: now,
				updatedAt: now,
			});
			await manager.flush();
			if (!message.isOfKind(DeliveryKind.WEBHOOK)) {
				throw new Error(`Delivery message ${messageId} is not a webhook`);
			}
			return toWebhookDeliveryDto({ targetId: endpointId, delivery, message });
		});
	}

	async requireEndpoint(
		manager: EntityManager,
		organizationId: string,
		endpointId: string,
		lockSecret = false
	): Promise<WebhookEndpoint> {
		const endpoint = await manager.findOne(
			WebhookEndpoint,
			{ id: endpointId, organizationId },
			lockSecret
				? {
						populate: ['encryptedSecret'],
						lockMode: LockMode.PESSIMISTIC_WRITE,
					}
				: {}
		);
		if (!endpoint) throw this.endpointNotFound();
		return endpoint;
	}

	private async validatedUrl(value: string): Promise<string> {
		try {
			return (await this.http.validateDestination(value)).toString();
		} catch (error) {
			if (error instanceof OutboundDestinationError) {
				throw new BadRequestException({
					code: WEBHOOK_PROBLEM_CODE.URL_REJECTED,
					message: error.message,
				});
			}
			throw error;
		}
	}

	private endpointNotFound(): NotFoundException {
		return new NotFoundException({
			code: WEBHOOK_PROBLEM_CODE.ENDPOINT_NOT_FOUND,
			message: 'Webhook endpoint not found',
		});
	}
}
