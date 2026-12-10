/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import { CONNECTION_RECORDS } from '../../abuse/constants/isp-complaint.constants';
import { FundingEvents } from '../../billing/constants/funding.constants';
import type { ApiKeyBudgetExhaustedEvent } from '../../billing/events/api-key-budget-exhausted.event';
import type { FundingNoticeEvent } from '../../billing/events/funding-notice.event';
import { addSeconds } from '../../common/utils/time.util';
import { MachineEvents } from '../../machine/constants/machine-events.constants';
import { Machine } from '../../machine/entities/machine.entity';
import type { MachineCheckFailedEvent } from '../../machine/events/machine-check-failed.event';
import {
	LimitsNoticeEvents,
	QuotaTierEvents,
} from '../../organization/constants/organization-quota-tier.constants';
import type { LimitsNoticeEvent } from '../../organization/events/limits-notice.event';
import type { Sandbox } from '../../sandbox/entities/sandbox.entity';
import { SandboxState } from '../../sandbox/enums/sandbox-state.enum';
import type { SandboxPriceIncreaseScheduledEvent } from '../../sandbox/events/sandbox-price-increase-scheduled.event';
import { UserAccessNoticeEvents } from '../../user/constants/user-access.constants';
import type { UserAccessNoticeEvent } from '../../user/events/user-access-notice.event';
import {
	AbuseNoticeEvents,
	HostNoticeEvents,
	NOTICE_KEY_SEPARATOR,
	SANDBOX_NOTICE_BATCH_SECONDS,
	SandboxNoticeEvents,
	VolumeNoticeEvents,
	WebhookNoticeEvents,
} from '../constants/notice.constants';
import { RealtimeOutboxDeduplication } from '../entities/realtime-outbox-deduplication.entity';
import { RealtimeOutboxEvent } from '../entities/realtime-outbox-event.entity';
import type { AbuseNoticeEvent } from '../events/abuse-notice.event';
import type { CounterNoticeForwardEvent } from '../events/counter-notice-forward.event';
import type { HostNoticeEvent } from '../events/host-notice.event';
import type { WebhookEndpointDisabledNoticeEvent } from '../events/webhook-endpoint-disabled-notice.event';
import type {
	MachineNoticeCheckOutboxPayload,
	RealtimeOutboxPayload,
} from '../types/realtime-outbox.types';

async function enqueue(
	manager: EntityManager,
	payload: RealtimeOutboxPayload,
	deduplicationKey: string,
	delaySeconds = 0
): Promise<void> {
	await manager.transactional(async (transaction) => {
		const claimed = await transaction
			.createQueryBuilder(RealtimeOutboxDeduplication)
			.insert({ deduplicationKey })
			.onConflict(['deduplicationKey'])
			.ignore()
			.execute('run');
		if (claimed.affectedRows === 0) return;
		const event = new RealtimeOutboxEvent(payload);
		await transaction
			.createQueryBuilder(RealtimeOutboxEvent)
			.insert({
				...event,
				deduplicationKey,
				availableAt: addSeconds(event.availableAt, delaySeconds),
			})
			.onConflict(['deduplicationKey'])
			.ignore()
			.execute('run');
	});
}

export function noticeKey(...parts: readonly (string | number)[]): string {
	return parts.join(NOTICE_KEY_SEPARATOR);
}

export function cooldownNoticeKey(
	at: Date,
	cooldownSeconds: number,
	...parts: readonly string[]
): string {
	return noticeKey(
		...parts,
		Math.floor(at.getTime() / (cooldownSeconds * MILLISECONDS_PER_SECOND))
	);
}

export function enqueueFundingNotice(
	manager: EntityManager,
	event: FundingNoticeEvent
): Promise<void> {
	return enqueue(
		manager,
		{
			topic: FundingEvents.NOTICE,
			organizationId: event.organizationId,
			noticeId: event.noticeId,
			notice: event.notice,
			observedAt: event.observedAt.toISOString(),
		},
		event.noticeId
	);
}

export function enqueueHostNotice(
	manager: EntityManager,
	event: HostNoticeEvent
): Promise<void> {
	return enqueue(
		manager,
		{
			topic: HostNoticeEvents.NOTICE,
			organizationId: event.organizationId,
			noticeId: event.noticeId,
			notice: event.notice,
			observedAt: event.observedAt.toISOString(),
		},
		event.noticeId
	);
}

export function enqueueAbuseNotice(
	manager: EntityManager,
	event: AbuseNoticeEvent
): Promise<void> {
	return enqueue(
		manager,
		{
			topic: AbuseNoticeEvents.NOTICE,
			organizationId: event.organizationId,
			noticeId: event.noticeId,
			notice: event.notice,
			observedAt: event.observedAt.toISOString(),
		},
		event.noticeId
	);
}

export function enqueueCounterNoticeForward(
	manager: EntityManager,
	event: CounterNoticeForwardEvent
): Promise<void> {
	return enqueue(
		manager,
		{ ...event, topic: AbuseNoticeEvents.FORWARD_COUNTER_NOTICE },
		noticeKey(AbuseNoticeEvents.FORWARD_COUNTER_NOTICE, event.reportId)
	);
}

export function enqueueAbuseDestructionEvidence(
	manager: EntityManager,
	sandboxId: string
): Promise<void> {
	return enqueue(
		manager,
		{ topic: AbuseNoticeEvents.CAPTURE_DESTRUCTION_EVIDENCE, sandboxId },
		noticeKey(AbuseNoticeEvents.CAPTURE_DESTRUCTION_EVIDENCE, sandboxId),
		CONNECTION_RECORDS.releaseGraceSeconds
	);
}

export function enqueueUserAccessNotice(
	manager: EntityManager,
	event: UserAccessNoticeEvent
): Promise<void> {
	return enqueue(
		manager,
		{ ...event, topic: UserAccessNoticeEvents.NOTICE },
		noticeKey(UserAccessNoticeEvents.NOTICE, event.kind, event.userId)
	);
}

export function enqueueApiKeyBudgetExhausted(
	manager: EntityManager,
	event: ApiKeyBudgetExhaustedEvent
): Promise<void> {
	return enqueue(
		manager,
		{
			...event,
			topic: FundingEvents.API_KEY_BUDGET_EXHAUSTED,
			observedAt: event.observedAt.toISOString(),
		},
		event.noticeId
	);
}

export function enqueueMachineCheckFailed(
	manager: EntityManager,
	event: MachineCheckFailedEvent,
	deduplicationKey: string
): Promise<void> {
	return enqueue(
		manager,
		{
			...event,
			topic: MachineEvents.CHECK_FAILED,
			observedAt: event.observedAt.toISOString(),
		},
		deduplicationKey
	);
}

export function enqueueMachineNoticeCheck(
	manager: EntityManager,
	payload: Omit<MachineNoticeCheckOutboxPayload, 'topic'>,
	deduplicationKey: string,
	delaySeconds: number
): Promise<void> {
	return enqueue(
		manager,
		{ topic: HostNoticeEvents.MACHINE_CHECK, ...payload },
		deduplicationKey,
		delaySeconds
	);
}

export function machineUnavailableNoticeKey(
	organizationId: string,
	machineId: string,
	unavailableSince: Date
): string {
	return noticeKey(
		SandboxNoticeEvents.MACHINE_UNAVAILABLE_CHECK,
		organizationId,
		machineId,
		unavailableSince.getTime()
	);
}

export async function enqueueSandboxMachineUnavailableNotice(
	manager: EntityManager,
	sandbox: Pick<Sandbox, 'organizationId' | 'machineId' | 'state'>
): Promise<void> {
	if (
		sandbox.state !== SandboxState.MACHINE_UNAVAILABLE ||
		!sandbox.machineId
	) {
		return;
	}
	const machine = await manager.findOne(
		Machine,
		{ id: sandbox.machineId },
		{ fields: ['lastHealthyAt', 'createdAt'] }
	);
	if (!machine) return;
	const unavailableSince = machine.lastHealthyAt ?? machine.createdAt;
	await enqueue(
		manager,
		{
			topic: SandboxNoticeEvents.MACHINE_UNAVAILABLE_CHECK,
			organizationId: sandbox.organizationId,
			machineId: machine.id,
			unavailableSince: unavailableSince.toISOString(),
		},
		machineUnavailableNoticeKey(
			sandbox.organizationId,
			machine.id,
			unavailableSince
		),
		SANDBOX_NOTICE_BATCH_SECONDS
	);
}

export function volumeMachineRetiredNoticeKey(
	organizationId: string,
	machineId: string
): string {
	return noticeKey(
		VolumeNoticeEvents.MACHINE_RETIRED,
		organizationId,
		machineId
	);
}

export function enqueueVolumeMachineRetiredNotice(
	manager: EntityManager,
	organizationId: string,
	machineId: string
): Promise<void> {
	return enqueue(
		manager,
		{ topic: VolumeNoticeEvents.MACHINE_RETIRED, organizationId, machineId },
		volumeMachineRetiredNoticeKey(organizationId, machineId)
	);
}

export function enqueueSandboxPriceIncreaseNotice(
	manager: EntityManager,
	event: SandboxPriceIncreaseScheduledEvent
): Promise<void> {
	return enqueue(
		manager,
		{
			topic: SandboxNoticeEvents.PRICE_INCREASE,
			organizationId: event.sandbox.organizationId,
			sandboxId: event.sandbox.id,
			placementPriceId: event.placementPriceId,
			priceIncreaseAt: event.priceIncreaseAt.toISOString(),
			currentHourlyMicroUsd: event.currentHourlyMicroUsd,
			newHourlyMicroUsd: event.newHourlyMicroUsd,
		},
		noticeKey(
			SandboxNoticeEvents.PRICE_INCREASE,
			event.placementPriceId,
			event.priceIncreaseAt.getTime()
		)
	);
}

export function enqueueLimitsNotice(
	manager: EntityManager,
	event: LimitsNoticeEvent
): Promise<void> {
	return enqueue(
		manager,
		{
			topic: LimitsNoticeEvents.NOTICE,
			organizationId: event.organizationId,
			noticeId: event.noticeId,
			notice: event.notice,
			observedAt: event.observedAt.toISOString(),
		},
		event.noticeId
	);
}

export function enqueueQuotaTierEvaluation(
	manager: EntityManager,
	organizationId: string,
	deduplicationKey: string
): Promise<void> {
	return enqueue(
		manager,
		{ topic: QuotaTierEvents.EVALUATE, organizationId },
		deduplicationKey
	);
}

export function enqueueWebhookEndpointDisabledNotice(
	manager: EntityManager,
	event: WebhookEndpointDisabledNoticeEvent
): Promise<void> {
	return enqueue(
		manager,
		{
			...event,
			topic: WebhookNoticeEvents.ENDPOINT_DISABLED,
			observedAt: event.observedAt.toISOString(),
		},
		event.noticeId
	);
}
