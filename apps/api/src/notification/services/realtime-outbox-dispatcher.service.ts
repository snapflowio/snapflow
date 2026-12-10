/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { RequestContext } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import { FundingEvents } from '../../billing/constants/funding.constants';
import { ApiKeyBudgetExhaustedEvent } from '../../billing/events/api-key-budget-exhausted.event';
import { FundingNoticeEvent } from '../../billing/events/funding-notice.event';
import { runWithAbortSignal } from '../../common/utils/concurrency/abort-scope.util';
import { fullJitterBackoffMilliseconds } from '../../common/utils/concurrency/full-jitter-backoff.util';
import { errorMessage, errorStack } from '../../common/utils/error/error.util';
import { addMilliseconds, addSeconds } from '../../common/utils/time.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { MachineEvents } from '../../machine/constants/machine-events.constants';
import { MachineCheckFailedEvent } from '../../machine/events/machine-check-failed.event';
import { MachineCreatedEvent } from '../../machine/events/machine-created.event';
import { MachineStateUpdatedEvent } from '../../machine/events/machine-state-updated.event';
import { MachineUnschedulableUpdatedEvent } from '../../machine/events/machine-unschedulable-updated.event';
import {
	LimitsNoticeEvents,
	QuotaTierEvents,
} from '../../organization/constants/organization-quota-tier.constants';
import { LimitsNoticeEvent } from '../../organization/events/limits-notice.event';
import { QuotaTierEvaluationEvent } from '../../organization/events/quota-tier-evaluation.event';
import { UserAccessNoticeEvents } from '../../user/constants/user-access.constants';
import { UserAccessNoticeEvent } from '../../user/events/user-access-notice.event';
import { VolumeEvents } from '../../volume/constants/volume-events.constants';
import { VolumeCreatedEvent } from '../../volume/events/volume-created.event';
import { VolumeLastUsedAtUpdatedEvent } from '../../volume/events/volume-last-used-at-updated.event';
import { VolumeStateUpdatedEvent } from '../../volume/events/volume-state-updated.event';
import {
	AbuseNoticeEvents,
	HostNoticeEvents,
	SandboxNoticeEvents,
	VolumeNoticeEvents,
	WebhookNoticeEvents,
} from '../constants/notice.constants';
import {
	REALTIME_OUTBOX,
	RealtimeOutboxStatus,
} from '../constants/realtime-outbox.constants';
import { RealtimeOutboxEvent } from '../entities/realtime-outbox-event.entity';
import { AbuseDestructionEvidenceEvent } from '../events/abuse-destruction-evidence.event';
import { AbuseNoticeEvent } from '../events/abuse-notice.event';
import { CounterNoticeForwardEvent } from '../events/counter-notice-forward.event';
import { HostNoticeEvent } from '../events/host-notice.event';
import { MachineNoticeCheckEvent } from '../events/machine-notice-check.event';
import { SandboxMachineUnavailableCheckEvent } from '../events/sandbox-machine-unavailable-check.event';
import { SandboxPriceIncreaseNoticeEvent } from '../events/sandbox-price-increase-notice.event';
import { VolumeMachineRetiredNoticeEvent } from '../events/volume-machine-retired-notice.event';
import { WebhookEndpointDisabledNoticeEvent } from '../events/webhook-endpoint-disabled-notice.event';
import type { RealtimeOutboxPayload } from '../types/realtime-outbox.types';

const ABANDONED_EVENT_ERROR =
	'The worker stopped during the last delivery attempt';

type StartedOutboxEvent = Pick<
	RealtimeOutboxEvent,
	'attempts' | 'payload' | 'createdAt'
>;

@Injectable()
export class RealtimeOutboxDispatcherService implements OnApplicationShutdown {
	private readonly logger = new Logger(RealtimeOutboxDispatcherService.name);
	private readonly inFlight = new Set<Promise<void>>();

	constructor(
		private readonly entityManager: EntityManager,
		private readonly eventEmitter: EventEmitter2
	) {}

	async dispatch(): Promise<void> {
		const capacity = REALTIME_OUTBOX.maxInFlight - this.inFlight.size;
		if (capacity <= 0) return;
		const lockId = randomUUID();
		const claimed = await RequestContext.create(
			this.entityManager,
			async () => {
				await this.failAbandoned();
				return this.claim(lockId, capacity);
			}
		);
		for (const { id } of claimed) {
			this.track(
				RequestContext.create(this.entityManager, () =>
					this.dispatchOne(id, lockId)
				)
			);
		}
	}

	async onApplicationShutdown(): Promise<void> {
		await Promise.all(this.inFlight);
	}

	private track(dispatch: Promise<void>): void {
		this.inFlight.add(dispatch);
		void dispatch.finally(() => this.inFlight.delete(dispatch));
	}

	private async failAbandoned(): Promise<void> {
		await this.entityManager.execute(
			`UPDATE realtime_outbox_event
			SET status = ?,
				"lockId" = NULL,
				"lockedUntil" = NULL,
				"lastError" = CASE WHEN status = ? THEN ? ELSE "lastError" END,
				"updatedAt" = transaction_timestamp()
			WHERE "createdAt" <= transaction_timestamp() - make_interval(secs => ?)
			  AND (
				status = ?
				OR (status = ? AND "lockedUntil" <= transaction_timestamp())
			  )`,
			[
				RealtimeOutboxStatus.FAILED,
				RealtimeOutboxStatus.PROCESSING,
				ABANDONED_EVENT_ERROR,
				REALTIME_OUTBOX.retryWindowSeconds,
				RealtimeOutboxStatus.PENDING,
				RealtimeOutboxStatus.PROCESSING,
			]
		);
	}

	private claim(
		lockId: string,
		limit: number
	): Promise<Pick<RealtimeOutboxEvent, 'id'>[]> {
		return this.entityManager.execute<Pick<RealtimeOutboxEvent, 'id'>[]>(
			`WITH candidates AS (
				SELECT id
				FROM realtime_outbox_event
				WHERE "createdAt" > transaction_timestamp() - make_interval(secs => ?)
				  AND "availableAt" <= transaction_timestamp()
				  AND (
					status = ?
					OR (
						status = ?
						AND "lockedUntil" <= transaction_timestamp()
					)
				  )
				ORDER BY "availableAt" ASC, id ASC
				FOR UPDATE SKIP LOCKED
				LIMIT ?
			)
			UPDATE realtime_outbox_event AS event
			SET status = ?,
				"lockId" = ?,
				"lockedUntil" = transaction_timestamp() + make_interval(secs => ?),
				"updatedAt" = transaction_timestamp()
			FROM candidates
			WHERE event.id = candidates.id
			RETURNING event.id`,
			[
				REALTIME_OUTBOX.retryWindowSeconds,
				RealtimeOutboxStatus.PENDING,
				RealtimeOutboxStatus.PROCESSING,
				limit,
				RealtimeOutboxStatus.PROCESSING,
				lockId,
				REALTIME_OUTBOX.claimSeconds,
			]
		);
	}

	private async startAttempt(
		eventId: string,
		lockId: string
	): Promise<StartedOutboxEvent | undefined> {
		const [started] = await this.entityManager.execute<StartedOutboxEvent[]>(
			`UPDATE realtime_outbox_event
			SET attempts = attempts + 1,
				"lockedUntil" = transaction_timestamp() + make_interval(secs => ?),
				"updatedAt" = transaction_timestamp()
			WHERE id = ? AND "lockId" = ? AND status = ?
			RETURNING attempts, payload, "createdAt"`,
			[
				REALTIME_OUTBOX.claimSeconds,
				eventId,
				lockId,
				RealtimeOutboxStatus.PROCESSING,
			]
		);
		return started;
	}

	private async dispatchOne(eventId: string, lockId: string): Promise<void> {
		const started = await this.startAttempt(eventId, lockId).catch(
			(error: unknown) => {
				this.logger.error(
					`Realtime outbox event ${eventId} could not start: ${errorMessage(error)}`,
					errorStack(error)
				);
				return undefined;
			}
		);
		if (!started) return;
		const { payload } = started;
		try {
			await runWithAbortSignal(
				AbortSignal.timeout(
					REALTIME_OUTBOX.claimSeconds * MILLISECONDS_PER_SECOND
				),
				() => this.publish(payload)
			);
			const publishedAt = await databaseNow(this.entityManager);
			await this.entityManager.nativeUpdate(
				RealtimeOutboxEvent,
				{
					id: eventId,
					lockId,
					status: RealtimeOutboxStatus.PROCESSING,
				},
				{
					status: RealtimeOutboxStatus.PUBLISHED,
					publishedAt,
					lockId: null,
					lockedUntil: null,
					lastError: null,
					updatedAt: publishedAt,
				}
			);
		} catch (error) {
			this.logger.error(
				`Realtime outbox event ${eventId} failed: ${errorMessage(error)}`,
				errorStack(error)
			);
			await this.releaseAfterFailure(eventId, lockId, started, error).catch(
				(releaseError: unknown) => {
					this.logger.error(
						`Realtime outbox event ${eventId} could not be released; it retries after its lease: ${errorMessage(releaseError)}`,
						errorStack(releaseError)
					);
				}
			);
		}
	}

	private async publish(payload: RealtimeOutboxPayload): Promise<void> {
		switch (payload.topic) {
			case MachineEvents.CREATED:
				await this.eventEmitter.emitAsync(
					payload.topic,
					new MachineCreatedEvent(payload.machine)
				);
				return;
			case MachineEvents.STATE_UPDATED:
				await this.eventEmitter.emitAsync(
					payload.topic,
					new MachineStateUpdatedEvent(
						payload.machine,
						payload.oldState,
						payload.newState
					)
				);
				return;
			case MachineEvents.UNSCHEDULABLE_UPDATED:
				await this.eventEmitter.emitAsync(
					payload.topic,
					new MachineUnschedulableUpdatedEvent(
						payload.machine,
						payload.oldUnschedulable,
						payload.newUnschedulable
					)
				);
				return;
			case VolumeEvents.CREATED:
				await this.eventEmitter.emitAsync(
					payload.topic,
					new VolumeCreatedEvent(payload.volume)
				);
				return;
			case VolumeEvents.STATE_UPDATED:
				await this.eventEmitter.emitAsync(
					payload.topic,
					new VolumeStateUpdatedEvent(
						payload.volume,
						payload.oldState,
						payload.newState
					)
				);
				return;
			case VolumeEvents.LAST_USED_AT_UPDATED:
				await this.eventEmitter.emitAsync(
					payload.topic,
					new VolumeLastUsedAtUpdatedEvent(payload.volume)
				);
				return;
			case FundingEvents.NOTICE:
				await this.eventEmitter.emitAsync(
					payload.topic,
					new FundingNoticeEvent(
						payload.organizationId,
						payload.noticeId,
						payload.notice,
						new Date(payload.observedAt)
					)
				);
				return;
			case HostNoticeEvents.NOTICE:
				await this.eventEmitter.emitAsync(
					payload.topic,
					new HostNoticeEvent(
						payload.organizationId,
						payload.noticeId,
						payload.notice,
						new Date(payload.observedAt)
					)
				);
				return;
			case AbuseNoticeEvents.NOTICE:
				await this.eventEmitter.emitAsync(
					payload.topic,
					new AbuseNoticeEvent(
						payload.organizationId,
						payload.noticeId,
						payload.notice,
						new Date(payload.observedAt)
					)
				);
				return;
			case LimitsNoticeEvents.NOTICE:
				await this.eventEmitter.emitAsync(
					payload.topic,
					new LimitsNoticeEvent(
						payload.organizationId,
						payload.noticeId,
						payload.notice,
						new Date(payload.observedAt)
					)
				);
				return;
			case QuotaTierEvents.EVALUATE:
				await this.eventEmitter.emitAsync(
					payload.topic,
					new QuotaTierEvaluationEvent(payload.organizationId)
				);
				return;
			case SandboxNoticeEvents.MACHINE_UNAVAILABLE_CHECK:
				await this.eventEmitter.emitAsync(
					payload.topic,
					new SandboxMachineUnavailableCheckEvent(
						payload.organizationId,
						payload.machineId,
						new Date(payload.unavailableSince)
					)
				);
				return;
			case VolumeNoticeEvents.MACHINE_RETIRED:
				await this.eventEmitter.emitAsync(
					payload.topic,
					new VolumeMachineRetiredNoticeEvent(
						payload.organizationId,
						payload.machineId
					)
				);
				return;
			case SandboxNoticeEvents.PRICE_INCREASE:
				await this.eventEmitter.emitAsync(
					payload.topic,
					new SandboxPriceIncreaseNoticeEvent(
						payload.organizationId,
						payload.sandboxId,
						payload.placementPriceId,
						new Date(payload.priceIncreaseAt),
						payload.currentHourlyMicroUsd,
						payload.newHourlyMicroUsd
					)
				);
				return;
			case HostNoticeEvents.MACHINE_CHECK:
				await this.eventEmitter.emitAsync(
					payload.topic,
					new MachineNoticeCheckEvent(
						payload.organizationId,
						payload.machineId,
						payload.state
					)
				);
				return;
			case FundingEvents.API_KEY_BUDGET_EXHAUSTED:
				await this.eventEmitter.emitAsync(
					payload.topic,
					new ApiKeyBudgetExhaustedEvent(
						payload.organizationId,
						payload.noticeId,
						payload.apiKeyId,
						payload.computeSpendLimitMicroUsd,
						payload.stoppedSandboxes,
						new Date(payload.observedAt)
					)
				);
				return;
			case MachineEvents.CHECK_FAILED:
				await this.eventEmitter.emitAsync(
					payload.topic,
					new MachineCheckFailedEvent(
						payload.organizationId,
						payload.machineId,
						payload.check,
						payload.failures,
						new Date(payload.observedAt)
					)
				);
				return;
			case AbuseNoticeEvents.FORWARD_COUNTER_NOTICE:
				await this.eventEmitter.emitAsync(
					payload.topic,
					new CounterNoticeForwardEvent(
						payload.organizationId,
						payload.reportId
					)
				);
				return;
			case AbuseNoticeEvents.CAPTURE_DESTRUCTION_EVIDENCE:
				await this.eventEmitter.emitAsync(
					payload.topic,
					new AbuseDestructionEvidenceEvent(payload.sandboxId)
				);
				return;
			case WebhookNoticeEvents.ENDPOINT_DISABLED:
				await this.eventEmitter.emitAsync(
					payload.topic,
					new WebhookEndpointDisabledNoticeEvent(
						payload.organizationId,
						payload.noticeId,
						payload.endpointId,
						payload.url,
						new Date(payload.observedAt)
					)
				);
				return;
			case UserAccessNoticeEvents.NOTICE:
				await this.eventEmitter.emitAsync(
					payload.topic,
					new UserAccessNoticeEvent(payload.userId, payload.kind)
				);
				return;
			default: {
				const unsupported: never = payload;
				throw new Error(
					`Unsupported realtime outbox payload: ${JSON.stringify(unsupported)}`
				);
			}
		}
	}

	private async releaseAfterFailure(
		eventId: string,
		lockId: string,
		{ attempts, createdAt }: StartedOutboxEvent,
		error: unknown
	): Promise<void> {
		const now = await databaseNow(this.entityManager);
		const exhausted =
			addSeconds(new Date(createdAt), REALTIME_OUTBOX.retryWindowSeconds) <=
			now;
		const availableAt = addMilliseconds(
			now,
			fullJitterBackoffMilliseconds(attempts - 1, REALTIME_OUTBOX.backoff)
		);

		await this.entityManager.nativeUpdate(
			RealtimeOutboxEvent,
			{
				id: eventId,
				lockId,
				status: RealtimeOutboxStatus.PROCESSING,
			},
			{
				status: exhausted
					? RealtimeOutboxStatus.FAILED
					: RealtimeOutboxStatus.PENDING,
				availableAt,
				lockId: null,
				lockedUntil: null,
				lastError: errorMessage(error).slice(
					0,
					REALTIME_OUTBOX.maximumStoredErrorLength
				),
				updatedAt: now,
			}
		);
	}
}
