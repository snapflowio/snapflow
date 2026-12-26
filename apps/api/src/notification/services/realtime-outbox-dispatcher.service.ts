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
import { AccountClosureEvents } from '../../account-closure/constants/account-closure.constants';
import { AccountDeletedNoticeEvent } from '../../account-closure/events/account-deleted-notice.event';
import { AccountDeletionScheduledNoticeEvent } from '../../account-closure/events/account-deletion-scheduled-notice.event';
import { runWithAbortSignal } from '../../common/utils/concurrency/abort-scope.util';
import { fullJitterBackoffMilliseconds } from '../../common/utils/concurrency/full-jitter-backoff.util';
import { processStopping } from '../../common/utils/concurrency/process-shutdown.util';
import { errorMessage, errorStack } from '../../common/utils/error/error.util';
import { addMilliseconds, addSeconds } from '../../common/utils/time.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { InFlightDeliveries } from '../../infra/outbox/utils/in-flight-deliveries.util';
import { ContractTerminationEvents } from '../../legal/constants/contract-termination.constants';
import { LegalAcceptanceEvents } from '../../legal/constants/legal-acceptance.constants';
import { LegalChangeNoticeEvents } from '../../legal/constants/legal-change-notice.constants';
import { ContractTerminationAcknowledgeEvent } from '../../legal/events/contract-termination-acknowledge.event';
import { ContractTerminationConfirmLinkEvent } from '../../legal/events/contract-termination-confirm-link.event';
import { ImmediatePerformanceConfirmationEvent } from '../../legal/events/immediate-performance-confirmation.event';
import { LegalChangeNoticeEvent } from '../../legal/events/legal-change-notice.event';
import { MachineEvents } from '../../machine/constants/machine-events.constants';
import { MachineCreatedEvent } from '../../machine/events/machine-created.event';
import { MachineErasedUnconfirmedEvent } from '../../machine/events/machine-erased-unconfirmed.event';
import { MachineStateUpdatedEvent } from '../../machine/events/machine-state-updated.event';
import { MachineUnschedulableUpdatedEvent } from '../../machine/events/machine-unschedulable-updated.event';
import { QuotaTierEvents } from '../../organization/constants/organization-quota-tier.constants';
import { QuotaTierEvaluationEvent } from '../../organization/events/quota-tier-evaluation.event';
import { AutoTopUpEvents } from '../../settlement/constants/auto-top-up.constants';
import { AutoTopUpConsentConfirmationEvent } from '../../settlement/events/auto-top-up-consent-confirmation.event';
import { SupportAccessEvents } from '../../support-access/constants/support-access.constants';
import { SupportAccessSessionStartedEvent } from '../../support-access/events/support-access-session-started.event';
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
} from '../constants/notice.constants';
import {
	REALTIME_BROADCAST_OUTBOX_TOPIC,
	REALTIME_OUTBOX,
	RealtimeOutboxStatus,
} from '../constants/realtime-outbox.constants';
import { RealtimeOutboxEvent } from '../entities/realtime-outbox-event.entity';
import { AbuseDestructionEvidenceEvent } from '../events/abuse-destruction-evidence.event';
import { CounterNoticeForwardEvent } from '../events/counter-notice-forward.event';
import { MachineNoticeCheckEvent } from '../events/machine-notice-check.event';
import { SandboxMachineUnavailableCheckEvent } from '../events/sandbox-machine-unavailable-check.event';
import { NotificationEmitter } from '../gateways/notification-emitter.abstract';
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
	private readonly inFlight = new InFlightDeliveries(
		REALTIME_OUTBOX.maxInFlight
	);
	private claiming: Promise<void> | undefined;
	private backlogged = false;
	private stopped = false;

	constructor(
		private readonly entityManager: EntityManager,
		private readonly eventEmitter: EventEmitter2,
		private readonly notificationEmitter: NotificationEmitter
	) {}

	async dispatch(): Promise<void> {
		await RequestContext.create(this.entityManager, () => this.failAbandoned());
		await this.claimNext();
	}

	async onApplicationShutdown(): Promise<void> {
		this.stopped = true;
		await this.claiming;
		await this.inFlight.drain();
	}

	private claimNext(): Promise<void> {
		this.claiming ??= this.fillFreeSlots().finally(() => {
			this.claiming = undefined;
		});
		return this.claiming;
	}

	private async fillFreeSlots(): Promise<void> {
		const { capacity } = this.inFlight;
		if (capacity <= 0 || this.stopped || processStopping()) return;
		const lockId = randomUUID();
		const claimed = await RequestContext.create(this.entityManager, () =>
			this.claim(lockId, capacity)
		);
		this.backlogged = claimed.length === capacity;
		for (const { id } of claimed) {
			const delivery = RequestContext.create(this.entityManager, () =>
				this.dispatchOne(id, lockId)
			);
			this.inFlight.track(delivery);
			void delivery.finally(() => this.continueBacklog());
		}
	}

	private continueBacklog(): void {
		if (!this.backlogged) return;
		this.claimNext().catch((error: unknown) => {
			this.logger.error(
				`Realtime outbox events could not be claimed: ${errorMessage(error)}`,
				errorStack(error)
			);
		});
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
			case REALTIME_BROADCAST_OUTBOX_TOPIC:
				this.notificationEmitter.emitBroadcast(
					payload.organizationId,
					payload.broadcast
				);
				return;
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
					new AbuseDestructionEvidenceEvent(payload.workloadId)
				);
				return;
			case LegalChangeNoticeEvents.NOTICE:
				await this.eventEmitter.emitAsync(
					payload.topic,
					new LegalChangeNoticeEvent(
						payload.userId,
						payload.kind,
						payload.version
					)
				);
				return;
			case ContractTerminationEvents.CONFIRM_LINK:
				await this.eventEmitter.emitAsync(
					payload.topic,
					new ContractTerminationConfirmLinkEvent(
						payload.userId,
						payload.kind,
						payload.requestedAt
					)
				);
				return;
			case ContractTerminationEvents.ACKNOWLEDGE:
				await this.eventEmitter.emitAsync(
					payload.topic,
					new ContractTerminationAcknowledgeEvent(
						payload.userId,
						payload.requestedKind,
						payload.kind,
						payload.requestedAt,
						payload.confirmedAt,
						payload.exportUntil
					)
				);
				return;
			case LegalAcceptanceEvents.CONFIRM_IMMEDIATE_PERFORMANCE:
				await this.eventEmitter.emitAsync(
					payload.topic,
					new ImmediatePerformanceConfirmationEvent(
						payload.acceptanceId,
						payload.organizationId,
						payload.recipient
					)
				);
				return;
			case AccountClosureEvents.DELETED_NOTICE:
				await this.eventEmitter.emitAsync(
					payload.topic,
					new AccountDeletedNoticeEvent(
						payload.userId,
						payload.email,
						payload.forfeitMicroUsd,
						payload.forfeitAcceptedAt
					)
				);
				return;
			case AccountClosureEvents.SCHEDULED_NOTICE:
				await this.eventEmitter.emitAsync(
					payload.topic,
					new AccountDeletionScheduledNoticeEvent(
						payload.userId,
						payload.email,
						payload.scheduledAt,
						payload.expiresAt,
						payload.destinationAddress
					)
				);
				return;
			case UserAccessNoticeEvents.NOTICE:
				await this.eventEmitter.emitAsync(
					payload.topic,
					new UserAccessNoticeEvent(payload.userId, payload.kind)
				);
				return;
			case SupportAccessEvents.SESSION_STARTED:
				await this.eventEmitter.emitAsync(
					payload.topic,
					new SupportAccessSessionStartedEvent(
						payload.grantId,
						payload.organizationId,
						payload.sessionId,
						payload.staffUserId,
						payload.targetUserId,
						payload.startedAt
					)
				);
				return;
			case AutoTopUpEvents.CONFIRM_CONSENT:
				await this.eventEmitter.emitAsync(
					payload.topic,
					new AutoTopUpConsentConfirmationEvent(
						payload.acceptanceId,
						payload.organizationId,
						payload.recipient,
						payload.agreed
					)
				);
				return;
			case MachineEvents.ERASED_UNCONFIRMED:
				await this.eventEmitter.emitAsync(
					payload.topic,
					new MachineErasedUnconfirmedEvent(
						payload.machineId,
						payload.organizationId,
						payload.erasedAt,
						payload.eraseCaseId,
						payload.eraseCaseStatus,
						payload.orderWithdrawn
					)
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
