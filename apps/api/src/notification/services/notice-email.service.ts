/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { ApiKey } from '../../auth/entities/api-key.entity';
import { apiKeyCreator } from '../../auth/utils/api-key-metadata.util';
import { FundingEvents } from '../../billing/constants/funding.constants';
import type { ApiKeyBudgetExhaustedEvent } from '../../billing/events/api-key-budget-exhausted.event';
import type { FundingNoticeEvent } from '../../billing/events/funding-notice.event';
import { IsolatedEntityManagerContext } from '../../common/decorators/isolated-entity-manager-context.decorator';
import { OnAsyncEvent } from '../../common/decorators/on-async-event.decorator';
import { settleSequentially } from '../../common/utils/concurrency/sequential-async.util';
import { MicroUsd } from '../../common/values/micro-usd.value';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import {
	EMAIL_CATEGORY,
	type NoticeEmailCategory,
} from '../../infra/email/constants/email.constants';
import { EmailService } from '../../infra/email/services/email.service';
import { MachineEvents } from '../../machine/constants/machine-events.constants';
import { Machine } from '../../machine/entities/machine.entity';
import type { MachineCheckFailedEvent } from '../../machine/events/machine-check-failed.event';
import {
	LimitsNoticeEvents,
	LimitsNoticeKind,
} from '../../organization/constants/organization-quota-tier.constants';
import { Organization } from '../../organization/entities/organization.entity';
import type { LimitsNoticeEvent } from '../../organization/events/limits-notice.event';
import { Sandbox } from '../../sandbox/entities/sandbox.entity';
import { SandboxState } from '../../sandbox/enums/sandbox-state.enum';
import { Volume } from '../../volume/entities/volume.entity';
import { VolumeState } from '../../volume/enums/volume-state.enum';
import {
	AbuseNoticeEvents,
	HOST_NOTICE_RECIPIENT_ROLES,
	HostNoticeEvents,
	HostNoticeKind,
	MACHINE_NOTICE_KIND,
	NOTICE_COOLDOWN_SECONDS,
	NOTICE_KEY_LIST_SEPARATOR,
	NOTICE_RECIPIENT_ROLES,
	SandboxNoticeEvents,
	VolumeNoticeEvents,
	WebhookNoticeEvents,
} from '../constants/notice.constants';
import type { AbuseNoticeEvent } from '../events/abuse-notice.event';
import { HostNoticeEvent } from '../events/host-notice.event';
import type { MachineNoticeCheckEvent } from '../events/machine-notice-check.event';
import type { SandboxMachineUnavailableCheckEvent } from '../events/sandbox-machine-unavailable-check.event';
import type { SandboxPriceIncreaseNoticeEvent } from '../events/sandbox-price-increase-notice.event';
import type { VolumeMachineRetiredNoticeEvent } from '../events/volume-machine-retired-notice.event';
import type { WebhookEndpointDisabledNoticeEvent } from '../events/webhook-endpoint-disabled-notice.event';
import { NotificationEmitter } from '../gateways/notification-emitter.abstract';
import {
	type NoticeAudience,
	noticeRecipients,
} from '../queries/notice-recipients.query';
import type { NoticeCopy } from '../types/notice.types';
import { abuseNoticeCopy } from '../utils/abuse-notice-copy.util';
import { apiKeyBudgetNoticeCopy } from '../utils/api-key-notice-copy.util';
import { fundingNoticeCopy } from '../utils/funding-notice-copy.util';
import { hostNoticeCopy } from '../utils/host-notice-copy.util';
import { limitsNoticeCopy } from '../utils/limits-notice-copy.util';
import { noticedMachineCheckFailures } from '../utils/machine-notice.util';
import { noticeUrl } from '../utils/notice-format.util';
import {
	cooldownNoticeKey,
	enqueueHostNotice,
	machineUnavailableNoticeKey,
	volumeMachineRetiredNoticeKey,
} from '../utils/notice-outbox.util';
import { machineUnavailableNoticeCopy } from '../utils/sandbox-notice-copy.util';
import { volumeMachineRetiredNoticeCopy } from '../utils/volume-notice-copy.util';
import { webhookEndpointDisabledNoticeCopy } from '../utils/webhook-notice-copy.util';

@Injectable()
export class NoticeEmailService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly notificationEmitter: NotificationEmitter,
		private readonly email: EmailService,
		private readonly config: TypedConfigService
	) {}

	@OnAsyncEvent({ event: SandboxNoticeEvents.MACHINE_UNAVAILABLE_CHECK })
	@IsolatedEntityManagerContext()
	async handleSandboxMachineUnavailableCheck(
		event: SandboxMachineUnavailableCheckEvent
	) {
		const [first, ...rest] = await this.entityManager.find(
			Sandbox,
			{
				organizationId: event.organizationId,
				machineId: event.machineId,
				state: SandboxState.MACHINE_UNAVAILABLE,
			},
			{
				fields: ['name', 'backupState', 'lastBackupAt'],
				orderBy: { name: QueryOrder.ASC },
			}
		);
		if (!first) return;
		await this.emailNotice(
			{
				organizationId: event.organizationId,
				noticeId: machineUnavailableNoticeKey(
					event.organizationId,
					event.machineId,
					event.unavailableSince
				),
			},
			EMAIL_CATEGORY.SANDBOX_NOTICE,
			{ roles: NOTICE_RECIPIENT_ROLES.SANDBOX },
			() =>
				machineUnavailableNoticeCopy({
					unavailableSince: event.unavailableSince,
					sandboxes: [first, ...rest],
				})
		);
	}

	@OnAsyncEvent({ event: VolumeNoticeEvents.MACHINE_RETIRED })
	@IsolatedEntityManagerContext()
	async handleVolumeMachineRetired(event: VolumeMachineRetiredNoticeEvent) {
		const [first, ...rest] = await this.entityManager.find(
			Volume,
			{
				organizationId: event.organizationId,
				homeMachineId: event.machineId,
				state: { $ne: VolumeState.DELETED },
			},
			{
				fields: ['name', 'backupArtifactId', 'lastBackupAt'],
				orderBy: { name: QueryOrder.ASC },
			}
		);
		if (!first) return;
		const machine = await this.entityManager.findOne(
			Machine,
			{ id: event.machineId },
			{ fields: ['withdrawnAt'] }
		);
		await this.emailNotice(
			{
				organizationId: event.organizationId,
				noticeId: volumeMachineRetiredNoticeKey(
					event.organizationId,
					event.machineId
				),
			},
			EMAIL_CATEGORY.SANDBOX_NOTICE,
			{ roles: NOTICE_RECIPIENT_ROLES.SANDBOX },
			() =>
				volumeMachineRetiredNoticeCopy({
					withdrawnAt: machine?.withdrawnAt ?? null,
					volumes: [first, ...rest],
				})
		);
	}

	@OnAsyncEvent({ event: SandboxNoticeEvents.PRICE_INCREASE })
	@IsolatedEntityManagerContext()
	async handleSandboxPriceIncrease(event: SandboxPriceIncreaseNoticeEvent) {
		const sandbox = await this.entityManager.findOne(
			Sandbox,
			{ id: event.sandboxId, organizationId: event.organizationId },
			{ fields: ['name'] }
		);
		if (!sandbox) return;
		const recipients = await noticeRecipients(
			this.entityManager,
			event.organizationId,
			{ roles: NOTICE_RECIPIENT_ROLES.SANDBOX }
		);
		await this.sendToEach(
			recipients,
			(recipient) =>
				this.email.sendPriceIncrease({
					placementPriceId: event.placementPriceId,
					recipient,
					sandboxName: sandbox.name,
					currentHourlyUsd: MicroUsd.parse(event.currentHourlyMicroUsd).toUsd(),
					newHourlyUsd: MicroUsd.parse(event.newHourlyMicroUsd).toUsd(),
					effectiveAt: event.priceIncreaseAt,
				}),
			`the price increase of placement price ${event.placementPriceId}`
		);
	}

	@OnAsyncEvent({ event: FundingEvents.NOTICE })
	@IsolatedEntityManagerContext()
	async handleFundingNotice(event: FundingNoticeEvent) {
		this.notificationEmitter.emitFundingNotice(event);
		await this.emailNotice(
			event,
			EMAIL_CATEGORY.BILLING_NOTICE,
			{ roles: NOTICE_RECIPIENT_ROLES.CUSTOMER },
			(organizationName) => fundingNoticeCopy(organizationName, event.notice)
		);
	}

	@OnAsyncEvent({ event: HostNoticeEvents.NOTICE })
	@IsolatedEntityManagerContext()
	async handleHostNotice(event: HostNoticeEvent) {
		await this.emailNotice(
			event,
			EMAIL_CATEGORY.HOST_NOTICE,
			{
				roles:
					HOST_NOTICE_RECIPIENT_ROLES[event.notice.kind] ??
					NOTICE_RECIPIENT_ROLES.HOST,
			},
			(organizationName) => hostNoticeCopy(organizationName, event.notice)
		);
	}

	@OnAsyncEvent({ event: AbuseNoticeEvents.NOTICE })
	@IsolatedEntityManagerContext()
	async handleAbuseNotice(event: AbuseNoticeEvent) {
		await this.emailNotice(
			event,
			EMAIL_CATEGORY.ABUSE_NOTICE,
			{ roles: NOTICE_RECIPIENT_ROLES.ABUSE },
			(organizationName) => abuseNoticeCopy(organizationName, event.notice)
		);
	}

	@OnAsyncEvent({ event: LimitsNoticeEvents.NOTICE })
	@IsolatedEntityManagerContext()
	async handleLimitsNotice(event: LimitsNoticeEvent) {
		const { notice } = event;
		await this.emailNotice(
			event,
			EMAIL_CATEGORY.LIMITS_NOTICE,
			notice.kind === LimitsNoticeKind.INCREASE_APPROVED ||
				notice.kind === LimitsNoticeKind.INCREASE_DENIED
				? {
						roles: NOTICE_RECIPIENT_ROLES.LIMITS_DECISION,
						userIds: notice.requesterUserId ? [notice.requesterUserId] : [],
					}
				: { roles: NOTICE_RECIPIENT_ROLES.LIMITS_TIER },
			(organizationName) => limitsNoticeCopy(organizationName, notice)
		);
	}

	@OnAsyncEvent({ event: HostNoticeEvents.MACHINE_CHECK })
	@IsolatedEntityManagerContext()
	async handleMachineNoticeCheck(event: MachineNoticeCheckEvent) {
		const machine = await this.entityManager.findOne(
			Machine,
			{ id: event.machineId, state: event.state },
			{ fields: ['name', 'readinessReason'] }
		);
		if (!machine) return;
		const kind = MACHINE_NOTICE_KIND[event.state];
		const observedAt = await databaseNow(this.entityManager);
		const machineNotice = { machineId: machine.id, machineName: machine.name };
		await enqueueHostNotice(
			this.entityManager,
			new HostNoticeEvent(
				event.organizationId,
				cooldownNoticeKey(
					observedAt,
					NOTICE_COOLDOWN_SECONDS.machine,
					kind,
					machine.id
				),
				kind === HostNoticeKind.MACHINE_FAILED
					? { kind, ...machineNotice, reason: machine.readinessReason }
					: { kind, ...machineNotice },
				observedAt
			)
		);
	}

	@OnAsyncEvent({ event: FundingEvents.API_KEY_BUDGET_EXHAUSTED })
	@IsolatedEntityManagerContext()
	async handleApiKeyBudgetExhausted(event: ApiKeyBudgetExhaustedEvent) {
		const apiKey = await this.entityManager.findOne(
			ApiKey,
			{ id: event.apiKeyId, referenceId: event.organizationId },
			{ fields: ['name', 'metadata'] }
		);
		if (!apiKey) return;
		const creatorId = apiKeyCreator(apiKey.metadata);
		await this.emailNotice(
			event,
			EMAIL_CATEGORY.BILLING_NOTICE,
			{
				roles: NOTICE_RECIPIENT_ROLES.API_KEY,
				userIds: creatorId ? [creatorId] : [],
			},
			(organizationName) =>
				apiKeyBudgetNoticeCopy(organizationName, apiKey.name, event)
		);
	}

	@OnAsyncEvent({ event: MachineEvents.CHECK_FAILED })
	@IsolatedEntityManagerContext()
	async handleMachineCheckFailed(event: MachineCheckFailedEvent) {
		const failures = noticedMachineCheckFailures(event.failures);
		if (failures.length === 0) return;
		const machine = await this.entityManager.findOne(
			Machine,
			{ id: event.machineId, organizationId: event.organizationId },
			{ fields: ['name'] }
		);
		if (!machine) return;
		const kind = HostNoticeKind.MACHINE_CHECK_FAILED;
		await enqueueHostNotice(
			this.entityManager,
			new HostNoticeEvent(
				event.organizationId,
				cooldownNoticeKey(
					event.observedAt,
					NOTICE_COOLDOWN_SECONDS.machine,
					kind,
					machine.id,
					event.check,
					failures.join(NOTICE_KEY_LIST_SEPARATOR)
				),
				{
					kind,
					machineId: machine.id,
					machineName: machine.name,
					check: event.check,
					failures,
				},
				event.observedAt
			)
		);
	}

	@OnAsyncEvent({ event: WebhookNoticeEvents.ENDPOINT_DISABLED })
	@IsolatedEntityManagerContext()
	async handleWebhookEndpointDisabled(
		event: WebhookEndpointDisabledNoticeEvent
	) {
		const disableAfterDays = this.config.get('webhooks.disableAfterDays');
		await this.emailNotice(
			event,
			EMAIL_CATEGORY.WEBHOOK_NOTICE,
			{ roles: NOTICE_RECIPIENT_ROLES.WEBHOOK },
			(organizationName) =>
				webhookEndpointDisabledNoticeCopy(
					organizationName,
					event,
					disableAfterDays
				)
		);
	}

	private async emailNotice(
		event: Pick<FundingNoticeEvent, 'organizationId' | 'noticeId'>,
		category: NoticeEmailCategory,
		audience: NoticeAudience,
		copyFor: (organizationName: string) => NoticeCopy
	): Promise<void> {
		const organization = await this.entityManager.findOne(
			Organization,
			{ id: event.organizationId },
			{ fields: ['name'] }
		);
		if (!organization) return;
		const { action, ...copy } = copyFor(organization.name);
		const dashboardUrl = this.config.get('dashboardUrl');
		const link = dashboardUrl
			? {
					label: action.label,
					url: noticeUrl(dashboardUrl, event.organizationId, action),
				}
			: null;
		const recipients = await noticeRecipients(
			this.entityManager,
			event.organizationId,
			audience
		);
		await this.sendToEach(
			recipients,
			(recipient) =>
				this.email.sendNotice({
					...copy,
					action: link,
					category,
					noticeId: event.noticeId,
					recipient,
				}),
			`notice ${event.noticeId}`
		);
	}

	private async sendToEach(
		recipients: readonly string[],
		send: (recipient: string) => Promise<void>,
		subject: string
	): Promise<void> {
		const failures = (await settleSequentially(recipients, send)).flatMap(
			(result) => (result.status === 'rejected' ? [result.reason] : [])
		);
		if (failures.length > 0) {
			throw new AggregateError(
				failures,
				`Could not email ${subject} to ${failures.length} recipients`
			);
		}
	}
}
