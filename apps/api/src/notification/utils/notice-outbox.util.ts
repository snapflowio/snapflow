/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { LegalDocumentKind } from '@snapflow/legal';
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import { REALTIME_TOPIC } from '@snapflow/schemas/notification/constants/realtime.constants';
import { NotificationEvent } from '@snapflow/schemas/notification-channel/enums/notification-event.enum';
import { CONNECTION_RECORDS } from '../../abuse/constants/isp-complaint.constants';
import { ApiKey } from '../../auth/entities/api-key.entity';
import { apiKeyCreator } from '../../auth/utils/api-key-metadata.util';
import type { ApiKeyBudgetExhaustedEvent } from '../../billing/events/api-key-budget-exhausted.event';
import type { FundingNoticeEvent } from '../../billing/events/funding-notice.event';
import { EMAIL_CATEGORY } from '../../infra/email/constants/email.constants';
import { LegalChangeNoticeEvents } from '../../legal/constants/legal-change-notice.constants';
import type { LegalChangeNoticeEvent } from '../../legal/events/legal-change-notice.event';
import { Machine } from '../../machine/entities/machine.entity';
import type { MachineCheckFailedEvent } from '../../machine/events/machine-check-failed.event';
import type { NotificationChannel } from '../../notification-channel/entities/notification-channel.entity';
import { NotificationTriggeredEvent } from '../../notification-channel/events/notification-triggered.event';
import { enqueueNotification } from '../../notification-channel/utils/notification-outbox.util';
import {
	LimitsNoticeKind,
	QuotaTierEvents,
} from '../../organization/constants/organization-quota-tier.constants';
import type { LimitsNoticeEvent } from '../../organization/events/limits-notice.event';
import { UserAccessNoticeEvents } from '../../user/constants/user-access.constants';
import type { UserAccessNoticeEvent } from '../../user/events/user-access-notice.event';
import type { WebhookEndpoint } from '../../webhook/entities/webhook-endpoint.entity';
import {
	apiKeyBudgetWebhook,
	fundingNoticeWebhook,
} from '../../webhook/utils/funding-webhook.util';
import { publishWebhook } from '../../webhook/utils/webhook-publish.util';
import {
	AbuseNoticeEvents,
	HOST_NOTICE_RECIPIENT_ROLES,
	HostNoticeEvents,
	HostNoticeKind,
	NOTICE_COOLDOWN_SECONDS,
	NOTICE_KEY_LIST_SEPARATOR,
	NOTICE_KEY_PREFIX,
	NOTICE_KEY_SEPARATOR,
	NOTICE_RECIPIENT_ROLES,
} from '../constants/notice.constants';
import type { AbuseNoticeEvent } from '../events/abuse-notice.event';
import type { CounterNoticeForwardEvent } from '../events/counter-notice-forward.event';
import { HostNoticeEvent } from '../events/host-notice.event';
import type { MachineNoticeCheckOutboxPayload } from '../types/realtime-outbox.types';
import { abuseNoticeCopy } from './abuse-notice-copy.util';
import { apiKeyBudgetNoticeCopy } from './api-key-notice-copy.util';
import {
	contractEndedNoticeCopy,
	contractReinstatedNoticeCopy,
} from './contract-ended-notice-copy.util';
import { deliveryTargetDisabledNoticeCopy } from './delivery-notice-copy.util';
import { fundingNoticeCopy } from './funding-notice-copy.util';
import { hostNoticeCopy } from './host-notice-copy.util';
import { limitsNoticeCopy } from './limits-notice-copy.util';
import { logBudgetReachedNoticeCopy } from './log-notice-copy.util';
import { noticedMachineCheckFailures } from './machine-notice.util';
import { deliverNotice } from './notice-delivery.util';
import { organizationNotice } from './notice-format.util';
import {
	type OrganizationSuspendedTerms,
	organizationSuspendedNoticeCopy,
} from './organization-suspended-notice-copy.util';
import { enqueueRealtimeBroadcasts } from './realtime-broadcast.util';
import { enqueueRealtimeOutboxEvent } from './realtime-outbox.util';

export interface DeliveryTargetDisabling {
	disabledAt: Date;
	disableAfterDays: number;
}

export interface LogBudgetReachedNotice {
	organizationId: string;
	day: string;
	logName: string;
	limitGib: number;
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
	const { organizationId, noticeId, notice, observedAt } = event;
	return deliverNotice(manager, {
		organizationId,
		noticeId,
		audience: { roles: NOTICE_RECIPIENT_ROLES.CUSTOMER },
		email: (organizationName) => ({
			category: EMAIL_CATEGORY.BILLING_NOTICE,
			...fundingNoticeCopy(organizationName, notice),
		}),
		publishElsewhere: async (transaction, organizationName) => {
			await enqueueRealtimeBroadcasts(transaction, organizationId, [
				{
					topic: REALTIME_TOPIC.FUNDING_NOTICE,
					data: { noticeId, observedAt: observedAt.toISOString(), ...notice },
				},
			]);
			await publishWebhook(transaction, fundingNoticeWebhook(event));
			await enqueueNotification(
				new NotificationTriggeredEvent(
					transaction,
					organizationId,
					{
						event: NotificationEvent.BILLING_LOW_BALANCE,
						...organizationNotice(
							organizationName,
							fundingNoticeCopy(organizationName, notice)
						),
					},
					noticeId
				)
			);
		},
	});
}

export function enqueueHostNotice(
	manager: EntityManager,
	{ organizationId, noticeId, notice }: HostNoticeEvent
): Promise<void> {
	return deliverNotice(manager, {
		organizationId,
		noticeId,
		audience: {
			roles:
				HOST_NOTICE_RECIPIENT_ROLES[notice.kind] ?? NOTICE_RECIPIENT_ROLES.HOST,
		},
		email: (organizationName) => ({
			category: EMAIL_CATEGORY.HOST_NOTICE,
			...hostNoticeCopy(organizationName, notice),
		}),
		publishElsewhere: async (transaction, organizationName) => {
			if (
				notice.kind !== HostNoticeKind.MACHINE_OFFLINE &&
				notice.kind !== HostNoticeKind.MACHINE_FAILED
			) {
				return;
			}
			await enqueueNotification(
				new NotificationTriggeredEvent(
					transaction,
					organizationId,
					{
						event: NotificationEvent.MACHINE_OFFLINE,
						machineName: notice.machineName,
						...organizationNotice(
							organizationName,
							hostNoticeCopy(organizationName, notice)
						),
					},
					noticeId
				)
			);
		},
	});
}

export function enqueueAbuseNotice(
	manager: EntityManager,
	{ organizationId, noticeId, notice }: AbuseNoticeEvent
): Promise<void> {
	return deliverNotice(manager, {
		organizationId,
		noticeId,
		audience: { roles: NOTICE_RECIPIENT_ROLES.ABUSE },
		email: (organizationName) => ({
			category: EMAIL_CATEGORY.ABUSE_NOTICE,
			...abuseNoticeCopy(organizationName, notice),
		}),
	});
}

export function enqueueCounterNoticeForward(
	manager: EntityManager,
	event: CounterNoticeForwardEvent
): Promise<void> {
	return enqueueRealtimeOutboxEvent(
		manager,
		{ ...event, topic: AbuseNoticeEvents.FORWARD_COUNTER_NOTICE },
		noticeKey(AbuseNoticeEvents.FORWARD_COUNTER_NOTICE, event.reportId)
	);
}

export function enqueueAbuseDestructionEvidence(
	manager: EntityManager,
	workloadId: string
): Promise<void> {
	return enqueueRealtimeOutboxEvent(
		manager,
		{ topic: AbuseNoticeEvents.CAPTURE_DESTRUCTION_EVIDENCE, workloadId },
		noticeKey(AbuseNoticeEvents.CAPTURE_DESTRUCTION_EVIDENCE, workloadId),
		CONNECTION_RECORDS.releaseGraceSeconds
	);
}

export function legalChangeNoticeKey(
	kind: LegalDocumentKind,
	version: string,
	userId: string
): string {
	return noticeKey(LegalChangeNoticeEvents.NOTICE, kind, version, userId);
}

export function enqueueLegalChangeNotice(
	manager: EntityManager,
	event: LegalChangeNoticeEvent
): Promise<void> {
	return enqueueRealtimeOutboxEvent(
		manager,
		{ ...event, topic: LegalChangeNoticeEvents.NOTICE },
		legalChangeNoticeKey(event.kind, event.version, event.userId)
	);
}

export function enqueueUserAccessNotice(
	manager: EntityManager,
	event: UserAccessNoticeEvent
): Promise<void> {
	return enqueueRealtimeOutboxEvent(
		manager,
		{ ...event, topic: UserAccessNoticeEvents.NOTICE },
		noticeKey(UserAccessNoticeEvents.NOTICE, event.kind, event.userId)
	);
}

export async function enqueueApiKeyBudgetExhausted(
	manager: EntityManager,
	event: ApiKeyBudgetExhaustedEvent
): Promise<void> {
	const { organizationId, noticeId, apiKeyId } = event;
	const apiKey = await manager.findOne(
		ApiKey,
		{ id: apiKeyId, referenceId: organizationId },
		{ fields: ['name', 'metadata'], disableIdentityMap: true }
	);
	if (!apiKey) return;
	const creatorId = apiKeyCreator(apiKey.metadata);
	await deliverNotice(manager, {
		organizationId,
		noticeId,
		audience: {
			roles: NOTICE_RECIPIENT_ROLES.API_KEY,
			userIds: creatorId ? [creatorId] : [],
		},
		email: (organizationName) => ({
			category: EMAIL_CATEGORY.BILLING_NOTICE,
			...apiKeyBudgetNoticeCopy(organizationName, apiKey.name, event),
		}),
		publishElsewhere: (transaction) =>
			publishWebhook(transaction, apiKeyBudgetWebhook(event)),
	});
}

export async function enqueueMachineCheckFailed(
	manager: EntityManager,
	{
		organizationId,
		machineId,
		check,
		failures: reportedFailures,
		observedAt,
	}: MachineCheckFailedEvent
): Promise<void> {
	const failures = noticedMachineCheckFailures(reportedFailures);
	if (failures.length === 0) return;
	const machine = await manager.findOne(
		Machine,
		{ id: machineId, organizationId },
		{ fields: ['name'], disableIdentityMap: true }
	);
	if (!machine) return;
	const kind = HostNoticeKind.MACHINE_CHECK_FAILED;
	await enqueueHostNotice(
		manager,
		new HostNoticeEvent(
			organizationId,
			cooldownNoticeKey(
				observedAt,
				NOTICE_COOLDOWN_SECONDS.machine,
				kind,
				machineId,
				check,
				failures.join(NOTICE_KEY_LIST_SEPARATOR)
			),
			{ kind, machineId, machineName: machine.name, check, failures },
			observedAt
		)
	);
}

export function enqueueMachineNoticeCheck(
	manager: EntityManager,
	payload: Omit<MachineNoticeCheckOutboxPayload, 'topic'>,
	deduplicationKey: string,
	delaySeconds: number
): Promise<void> {
	return enqueueRealtimeOutboxEvent(
		manager,
		{ topic: HostNoticeEvents.MACHINE_CHECK, ...payload },
		deduplicationKey,
		delaySeconds
	);
}

export function enqueueLimitsNotice(
	manager: EntityManager,
	{ organizationId, noticeId, notice }: LimitsNoticeEvent
): Promise<void> {
	return deliverNotice(manager, {
		organizationId,
		noticeId,
		audience:
			notice.kind === LimitsNoticeKind.INCREASE_APPROVED ||
			notice.kind === LimitsNoticeKind.INCREASE_DENIED
				? {
						roles: NOTICE_RECIPIENT_ROLES.LIMITS_DECISION,
						userIds: notice.requesterUserId ? [notice.requesterUserId] : [],
					}
				: { roles: NOTICE_RECIPIENT_ROLES.LIMITS_TIER },
		email: (organizationName) => ({
			category: EMAIL_CATEGORY.LIMITS_NOTICE,
			...limitsNoticeCopy(organizationName, notice),
		}),
	});
}

export function enqueueLogBudgetReachedNotice(
	manager: EntityManager,
	{ organizationId, day, logName, limitGib }: LogBudgetReachedNotice
): Promise<void> {
	return deliverNotice(manager, {
		organizationId,
		noticeId: noticeKey(
			NOTICE_KEY_PREFIX.LOG_BUDGET_REACHED,
			organizationId,
			logName,
			day
		),
		audience: { roles: NOTICE_RECIPIENT_ROLES.LOGS },
		email: (organizationName) => ({
			category: EMAIL_CATEGORY.LIMITS_NOTICE,
			...logBudgetReachedNoticeCopy(organizationName, logName, limitGib),
		}),
	});
}

export function enqueueQuotaTierEvaluation(
	manager: EntityManager,
	organizationId: string,
	deduplicationKey: string
): Promise<void> {
	return enqueueRealtimeOutboxEvent(
		manager,
		{ topic: QuotaTierEvents.EVALUATE, organizationId },
		deduplicationKey
	);
}

export interface ContractEndedNotice {
	organizationId: string;
	suspendedAt: Date;
	deletedAfter: Date;
}

export function enqueueContractEndedNotice(
	manager: EntityManager,
	{ organizationId, suspendedAt, deletedAfter }: ContractEndedNotice
): Promise<void> {
	return deliverNotice(manager, {
		organizationId,
		noticeId: noticeKey(
			NOTICE_KEY_PREFIX.CONTRACT_ENDED,
			organizationId,
			suspendedAt.getTime()
		),
		audience: { roles: NOTICE_RECIPIENT_ROLES.CONTRACT_ENDED },
		email: (organizationName) => ({
			category: EMAIL_CATEGORY.ACCOUNT_NOTICE,
			...contractEndedNoticeCopy(organizationName, deletedAfter),
		}),
	});
}

export interface ContractReinstatedNotice {
	organizationId: string;
	personal: boolean;
	reinstatedAt: Date;
}

export function enqueueContractReinstatedNotice(
	manager: EntityManager,
	{ organizationId, personal, reinstatedAt }: ContractReinstatedNotice
): Promise<void> {
	return deliverNotice(manager, {
		organizationId,
		noticeId: noticeKey(
			NOTICE_KEY_PREFIX.CONTRACT_REINSTATED,
			organizationId,
			reinstatedAt.getTime()
		),
		audience: { roles: NOTICE_RECIPIENT_ROLES.CONTRACT_ENDED },
		email: (organizationName) => ({
			category: EMAIL_CATEGORY.ACCOUNT_NOTICE,
			...contractReinstatedNoticeCopy(personal ? null : organizationName),
		}),
	});
}

export interface OrganizationSuspendedNotice
	extends OrganizationSuspendedTerms {
	organizationId: string;
	suspendedAt: Date;
}

export function enqueueOrganizationSuspendedNotice(
	manager: EntityManager,
	{ organizationId, suspendedAt, ...terms }: OrganizationSuspendedNotice
): Promise<void> {
	return deliverNotice(manager, {
		organizationId,
		noticeId: noticeKey(
			NOTICE_KEY_PREFIX.ORGANIZATION_SUSPENDED,
			organizationId,
			suspendedAt.getTime()
		),
		audience: { roles: NOTICE_RECIPIENT_ROLES.ORGANIZATION_SUSPENDED },
		email: (organizationName) => ({
			category: EMAIL_CATEGORY.ACCOUNT_NOTICE,
			...organizationSuspendedNoticeCopy(organizationName, terms),
		}),
	});
}

export function enqueueDeliveryTargetDisabledNotice(
	manager: EntityManager,
	target: WebhookEndpoint | NotificationChannel,
	{ disabledAt, disableAfterDays }: DeliveryTargetDisabling
): Promise<void> {
	return deliverNotice(manager, {
		organizationId: target.organizationId,
		noticeId: noticeKey(
			NOTICE_KEY_PREFIX.DELIVERY_TARGET_DISABLED,
			target.id,
			disabledAt.getTime()
		),
		audience: { roles: NOTICE_RECIPIENT_ROLES.DELIVERY },
		email: (organizationName) => ({
			category: EMAIL_CATEGORY.DELIVERY_NOTICE,
			...deliveryTargetDisabledNoticeCopy(
				organizationName,
				target,
				disableAfterDays
			),
		}),
	});
}
