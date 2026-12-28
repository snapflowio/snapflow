/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { type EntityClass, RequestContext } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { SECONDS_PER_DAY } from '@snapflow/schemas/common/constants/time.constants';
import { errorMessage, errorStack } from '../../common/utils/error/error.util';
import { addSeconds } from '../../common/utils/time.util';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { InFlightDeliveries } from '../../infra/outbox/utils/in-flight-deliveries.util';
import { NoticeEmailSender } from '../../notification/services/notice-email-sender.service';
import { enqueueDeliveryTargetDisabledNotice } from '../../notification/utils/notice-outbox.util';
import { NotificationChannel } from '../../notification-channel/entities/notification-channel.entity';
import { NotificationSenderService } from '../../notification-channel/services/notification-sender.service';
import { WebhookEndpoint } from '../../webhook/entities/webhook-endpoint.entity';
import { WebhookSenderService } from '../../webhook/services/webhook-sender.service';
import {
	DELIVERY_DISPATCH,
	DELIVERY_TARGET_COLUMN,
} from '../constants/delivery.constants';
import { Delivery } from '../entities/delivery.entity';
import { DeliveryAttempt } from '../entities/delivery-attempt.entity';
import { DeliveryMessage } from '../entities/delivery-message.entity';
import { DeliveryAttemptTrigger } from '../enums/delivery-attempt-trigger.enum';
import { DeliveryKind } from '../enums/delivery-kind.enum';
import { PermanentDeliveryError } from '../exceptions/permanent-delivery.exception';
import {
	claimDueDeliveries,
	releaseDeliveryAfterFailure,
} from '../queries/delivery-dispatch.query';
import { recordDeliveryTargetFailure } from '../queries/delivery-target-failure.query';
import type { DeliveryResult, DeliverySender } from '../types/delivery.types';
import {
	deliveryFailureReason,
	failedDeliveryResult,
	nextRetryDelaySeconds,
	settledDeliveryStatus,
} from '../utils/delivery-outcome.util';

type MonitoredTarget = WebhookEndpoint | NotificationChannel;

const MONITORED_TARGETS: Partial<
	Record<DeliveryKind, EntityClass<MonitoredTarget>>
> = {
	[DeliveryKind.WEBHOOK]: WebhookEndpoint,
	[DeliveryKind.CHANNEL]: NotificationChannel,
};

const TARGET_DISABLED_ERROR = 'The receiver is disabled';

interface DeliveryLane<Kind extends DeliveryKind> {
	sender: DeliverySender<Kind>;
	inFlight: InFlightDeliveries;
}

interface DeliveryOutcome extends DeliveryResult {
	durationMilliseconds: number;
}

function laneOf<Kind extends DeliveryKind>(
	sender: DeliverySender<Kind>
): DeliveryLane<Kind> {
	return {
		sender,
		inFlight: new InFlightDeliveries(
			DELIVERY_DISPATCH.concurrency[sender.kind]
		),
	};
}

@Injectable()
export class DeliveryDispatcherService implements OnApplicationShutdown {
	private readonly logger = new Logger(DeliveryDispatcherService.name);
	private readonly webhooks: DeliveryLane<DeliveryKind.WEBHOOK>;
	private readonly channels: DeliveryLane<DeliveryKind.CHANNEL>;
	private readonly emails: DeliveryLane<DeliveryKind.EMAIL>;
	private readonly disableAfterDays: number;

	constructor(
		private readonly entityManager: EntityManager,
		webhookSender: WebhookSenderService,
		notificationSender: NotificationSenderService,
		noticeEmailSender: NoticeEmailSender,
		config: TypedConfigService
	) {
		this.webhooks = laneOf(webhookSender);
		this.channels = laneOf(notificationSender);
		this.emails = laneOf(noticeEmailSender);
		this.disableAfterDays = config.get('webhooks.disableAfterDays');
	}

	async dispatch(): Promise<void> {
		await this.dispatchLane(this.webhooks);
		await this.dispatchLane(this.channels);
		await this.dispatchLane(this.emails);
	}

	async onApplicationShutdown(): Promise<void> {
		await Promise.all(
			[this.webhooks, this.channels, this.emails].map(({ inFlight }) =>
				inFlight.drain()
			)
		);
	}

	private async dispatchLane<Kind extends DeliveryKind>({
		sender,
		inFlight,
	}: DeliveryLane<Kind>): Promise<void> {
		const { capacity } = inFlight;
		if (capacity <= 0) return;
		await RequestContext.create(this.entityManager, async () => {
			const lockId = randomUUID();
			const claimed = await claimDueDeliveries(this.entityManager, {
				kind: sender.kind,
				batchSize: capacity,
				perTargetLimit: DELIVERY_DISPATCH.perTargetLimit,
				perOrganizationLimit: DELIVERY_DISPATCH.perOrganizationLimit,
				lockId,
				leaseSeconds:
					sender.leaseSeconds + DELIVERY_DISPATCH.leaseMarginSeconds,
			});
			for (const deliveryId of claimed) {
				inFlight.track(this.deliverOne(sender, deliveryId, lockId));
			}
		});
	}

	private async deliverOne<Kind extends DeliveryKind>(
		sender: DeliverySender<Kind>,
		deliveryId: string,
		lockId: string
	): Promise<void> {
		const manager = this.entityManager.fork();
		try {
			await this.process(manager, sender, deliveryId, lockId);
		} catch (error) {
			this.logger.error(
				`Delivery ${deliveryId} could not be processed: ${errorMessage(error)}`,
				errorStack(error)
			);
			await releaseDeliveryAfterFailure(manager, {
				deliveryId,
				lockId,
				backoffSeconds: DELIVERY_DISPATCH.failureBackoffSeconds,
				maximumAttempts: sender.maximumAttempts,
			}).catch((releaseError: unknown) =>
				this.logger.error(
					`Delivery ${deliveryId} could not be released; it retries after its lease: ${errorMessage(releaseError)}`,
					errorStack(releaseError)
				)
			);
		}
	}

	private async process<Kind extends DeliveryKind>(
		manager: EntityManager,
		sender: DeliverySender<Kind>,
		deliveryId: string,
		lockId: string
	): Promise<void> {
		const delivery = await manager.findOne(Delivery, {
			id: deliveryId,
			lockId,
		});
		if (!delivery) return;
		const message = await manager.findOneOrFail(DeliveryMessage, {
			id: delivery.messageId,
		});
		const targetId = delivery[DELIVERY_TARGET_COLUMN[sender.kind]];
		if (!targetId || !message.isOfKind(sender.kind)) {
			throw new Error(
				`Delivery ${deliveryId} is not a ${sender.kind} delivery`
			);
		}
		const monitored = MONITORED_TARGETS[sender.kind];
		const target = monitored
			? await manager.findOneOrFail(monitored, { id: targetId })
			: null;
		const outcome = await this.attempt(async () => {
			if (target?.enabled === false) {
				throw new PermanentDeliveryError(TARGET_DISABLED_ERROR);
			}
			return sender.send({
				manager,
				message,
				targetId,
				idempotencyKey: idempotencyKey(delivery),
			});
		});
		await this.record(manager, sender, delivery, target, lockId, outcome);
	}

	private async attempt(
		send: () => Promise<DeliveryResult>
	): Promise<DeliveryOutcome> {
		const startedAt = performance.now();
		const result = await send().catch(failedDeliveryResult);
		return {
			...result,
			durationMilliseconds: Math.round(performance.now() - startedAt),
		};
	}

	private async record<Kind extends DeliveryKind>(
		manager: EntityManager,
		sender: DeliverySender<Kind>,
		delivery: Delivery,
		target: MonitoredTarget | null,
		lockId: string,
		outcome: DeliveryOutcome
	): Promise<void> {
		const { succeeded, responseStatus, responseBody, error } = outcome;
		await manager.transactional(async (transaction) => {
			const now = await databaseNow(transaction);
			const attempts = delivery.attempts + 1;
			const retryDelaySeconds = nextRetryDelaySeconds(
				outcome,
				attempts,
				sender.maximumAttempts
			);
			transaction.create(DeliveryAttempt, {
				id: randomUUID(),
				deliveryId: delivery.id,
				trigger: delivery.nextTrigger,
				succeeded,
				responseStatus,
				responseBody,
				error,
				durationMilliseconds: outcome.durationMilliseconds,
				createdAt: now,
			});
			const leased = await transaction.nativeUpdate(
				Delivery,
				{ id: delivery.id, lockId },
				{
					status: settledDeliveryStatus(outcome, retryDelaySeconds),
					attempts,
					nextTrigger: DeliveryAttemptTrigger.SCHEDULED,
					nextAttemptAt:
						retryDelaySeconds === undefined
							? null
							: addSeconds(now, retryDelaySeconds),
					lastAttemptAt: now,
					lastResponseStatus: responseStatus,
					lockId: null,
					lockedUntil: null,
					updatedAt: now,
				}
			);
			if (leased === 0) {
				throw new Error(
					`Delivery ${delivery.id} lost its lease before the attempt was recorded`
				);
			}
			if (target?.enabled) {
				await this.recordHealth(transaction, target, outcome, now);
			}
		});
	}

	private async recordHealth(
		transaction: EntityManager,
		target: MonitoredTarget,
		outcome: DeliveryOutcome,
		now: Date
	): Promise<void> {
		const entity =
			target instanceof WebhookEndpoint ? WebhookEndpoint : NotificationChannel;
		if (outcome.succeeded) {
			await transaction.nativeUpdate<MonitoredTarget>(
				entity,
				{ id: target.id },
				{
					failingSince: null,
					lastError: null,
					lastSucceededAt: now,
					updatedAt: now,
				}
			);
			return;
		}
		const { disabled } = await recordDeliveryTargetFailure(
			transaction,
			entity,
			{
				targetId: target.id,
				error: deliveryFailureReason(outcome),
				now,
				failingSinceCutoff: addSeconds(
					now,
					-this.disableAfterDays * SECONDS_PER_DAY
				),
			}
		);
		if (!disabled) return;
		await enqueueDeliveryTargetDisabledNotice(transaction, target, {
			disabledAt: now,
			disableAfterDays: this.disableAfterDays,
		});
	}
}

function idempotencyKey({ id, attempts, nextTrigger }: Delivery): string {
	return nextTrigger === DeliveryAttemptTrigger.MANUAL
		? `${id}/${attempts}`
		: id;
}
