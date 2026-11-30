/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { AuthEvents } from '../../auth/constants/auth-events.constants';
import type { ApiKeyRevokedEvent } from '../../auth/events/api-key-revoked.event';
import type { SessionRevokedEvent } from '../../auth/events/session-revoked.event';
import { IsolatedEntityManagerContext } from '../../common/decorators/isolated-entity-manager-context.decorator';
import { OnAsyncEvent } from '../../common/decorators/on-async-event.decorator';
import { AUTH_CREDENTIAL_TYPES } from '../../common/types/organization-auth-context.types';
import { settleSequentially } from '../../common/utils/concurrency/sequential-async.util';
import { MicroUsd } from '../../common/values/micro-usd.value';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { EmailService } from '../../infra/email/services/email.service';
import { MachineEvents } from '../../machine/constants/machine-events.constants';
import { Machine } from '../../machine/entities/machine.entity';
import { MachineCreatedEvent } from '../../machine/events/machine-created.event';
import { MachineStateUpdatedEvent } from '../../machine/events/machine-state-updated.event';
import { MachineUnschedulableUpdatedEvent } from '../../machine/events/machine-unschedulable-updated.event';
import { OrganizationEvents } from '../../organization/constants/organization-events.constants';
import type { OrganizationAuthorizationChangedEvent } from '../../organization/events/organization-authorization-changed.event';
import type { OrganizationDeletedEvent } from '../../organization/events/organization-deleted.event';
import type { OrganizationMembershipChangedEvent } from '../../organization/events/organization-membership-changed.event';
import { organizationAdminEmails } from '../../organization/queries/organization-admin-emails.query';
import { SandboxEvents } from '../../sandbox/constants/sandbox-events.constants';
import { SandboxDto } from '../../sandbox/dto/sandbox.dto';
import { Sandbox } from '../../sandbox/entities/sandbox.entity';
import { SandboxState } from '../../sandbox/enums/sandbox-state.enum';
import { SandboxCreatedEvent } from '../../sandbox/events/sandbox-create.event';
import { SandboxDesiredStateUpdatedEvent } from '../../sandbox/events/sandbox-desired-state-updated.event';
import { SandboxPriceIncreaseScheduledEvent } from '../../sandbox/events/sandbox-price-increase-scheduled.event';
import { SandboxStateUpdatedEvent } from '../../sandbox/events/sandbox-state-updated.event';
import { SandboxService } from '../../sandbox/services/sandbox/sandbox.service';
import { SnapshotEvents } from '../../snapshot/constants/snapshot-events.constants';
import { SnapshotCreatedEvent } from '../../snapshot/events/snapshot-created.event';
import { SnapshotRemovedEvent } from '../../snapshot/events/snapshot-removed.event';
import { SnapshotStateUpdatedEvent } from '../../snapshot/events/snapshot-state-updated.event';
import { UserEvents } from '../../user/constants/user-events.constants';
import type { UserAuthorizationChangedEvent } from '../../user/events/user-authorization-changed.event';
import type { UserDeletedEvent } from '../../user/events/user-deleted.event';
import { VolumeEvents } from '../../volume/constants/volume-events.constants';
import { VolumeCreatedEvent } from '../../volume/events/volume-created.event';
import { VolumeLastUsedAtUpdatedEvent } from '../../volume/events/volume-last-used-at-updated.event';
import { VolumeStateUpdatedEvent } from '../../volume/events/volume-state-updated.event';
import {
	HostNoticeEvents,
	MACHINE_NOTICE_GRACE_SECONDS,
	SANDBOX_NOTICE_BATCH_SECONDS,
} from '../constants/notice.constants';
import { NotificationEmitter } from '../gateways/notification-emitter.abstract';
import { isNoticedMachineState } from '../utils/machine-notice.util';
import {
	enqueueMachineNoticeCheck,
	enqueueSandboxMachineUnavailableCheck,
	noticeKey,
} from '../utils/notice-outbox.util';

@Injectable()
export class NotificationService {
	private readonly logger = new Logger(NotificationService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly notificationEmitter: NotificationEmitter,
		private readonly sandboxService: SandboxService,
		private readonly email: EmailService,
		private readonly config: TypedConfigService
	) {}

	get em(): EntityManager {
		return this.entityManager;
	}

	@OnEvent(UserEvents.AUTHORIZATION_CHANGED)
	handleUserAuthorizationChanged(event: UserAuthorizationChangedEvent): void {
		this.notificationEmitter.evictUser(event.userId);
	}

	@OnEvent(OrganizationEvents.AUTHORIZATION_CHANGED)
	handleOrganizationAuthorizationChanged(
		event: OrganizationAuthorizationChangedEvent
	): void {
		this.notificationEmitter.evictOrganization(event.organizationId);
	}

	@OnEvent(OrganizationEvents.DELETED)
	handleOrganizationDeleted(event: OrganizationDeletedEvent): void {
		this.notificationEmitter.evictOrganization(event.organizationId);
	}

	@OnEvent(OrganizationEvents.MEMBERSHIP_CHANGED)
	handleOrganizationMembershipChanged(
		event: OrganizationMembershipChangedEvent
	): void {
		this.notificationEmitter.evictMember(event.organizationId, event.userId);
	}

	@OnEvent(UserEvents.DELETED)
	handleUserDeleted(event: UserDeletedEvent): void {
		this.notificationEmitter.evictUser(event.userId);
	}

	@OnEvent(AuthEvents.SESSION_REVOKED)
	handleSessionRevoked(event: SessionRevokedEvent): void {
		this.notificationEmitter.evictCredential({
			type: AUTH_CREDENTIAL_TYPES.SESSION,
			id: event.sessionId,
		});
	}

	@OnEvent(AuthEvents.API_KEY_REVOKED)
	handleApiKeyRevoked(event: ApiKeyRevokedEvent): void {
		this.notificationEmitter.evictCredential({
			type: AUTH_CREDENTIAL_TYPES.API_KEY,
			id: event.apiKeyId,
		});
	}

	@OnEvent(SandboxEvents.CREATED)
	@IsolatedEntityManagerContext()
	async handleSandboxCreated(event: SandboxCreatedEvent) {
		const dto = await this.currentSandboxDto(event.sandbox.id);
		this.notificationEmitter.emitSandboxCreated(dto);
	}

	@OnEvent(SandboxEvents.STATE_UPDATED)
	@IsolatedEntityManagerContext()
	async handleSandboxStateUpdated(event: SandboxStateUpdatedEvent) {
		const dto = await this.currentSandboxDto(event.sandbox.id);
		this.notificationEmitter.emitSandboxStateUpdated(
			dto,
			event.oldState,
			event.newState
		);
		if (event.newState === SandboxState.MACHINE_UNAVAILABLE) {
			await this.queueMachineUnavailableNotice(event.sandbox.id);
		}
	}

	private async queueMachineUnavailableNotice(
		sandboxId: string
	): Promise<void> {
		const sandbox = await this.entityManager.findOne(
			Sandbox,
			{ id: sandboxId, state: SandboxState.MACHINE_UNAVAILABLE },
			{ fields: ['organizationId', 'machineId'] }
		);
		if (!sandbox?.machineId) return;
		const machine = await this.entityManager.findOne(
			Machine,
			{ id: sandbox.machineId },
			{ fields: ['lastHealthyAt', 'createdAt'] }
		);
		if (!machine) return;
		await enqueueSandboxMachineUnavailableCheck(
			this.entityManager,
			{
				organizationId: sandbox.organizationId,
				machineId: machine.id,
				unavailableSince: (
					machine.lastHealthyAt ?? machine.createdAt
				).toISOString(),
			},
			SANDBOX_NOTICE_BATCH_SECONDS
		);
	}

	@OnEvent(SandboxEvents.DESIRED_STATE_UPDATED)
	@IsolatedEntityManagerContext()
	async handleSandboxDesiredStateUpdated(
		event: SandboxDesiredStateUpdatedEvent
	) {
		const dto = await this.currentSandboxDto(event.sandbox.id);
		this.notificationEmitter.emitSandboxDesiredStateUpdated(
			dto,
			event.oldDesiredState,
			event.newDesiredState
		);
	}

	@OnEvent(SandboxEvents.PRICE_INCREASE_SCHEDULED)
	@IsolatedEntityManagerContext()
	async handleSandboxPriceIncreaseScheduled(
		event: SandboxPriceIncreaseScheduledEvent
	) {
		const dto = await this.currentSandboxDto(event.sandbox.id);
		this.notificationEmitter.emitSandboxPriceIncreaseScheduled(dto, event);
		const recipients = await organizationAdminEmails(
			this.entityManager,
			event.sandbox.organizationId
		);
		await settleSequentially(recipients, (recipient) =>
			this.email
				.sendPriceIncrease({
					placementPriceId: event.placementPriceId,
					recipient,
					sandboxName: dto.name,
					currentHourlyUsd: MicroUsd.parse(event.currentHourlyMicroUsd).toUsd(),
					newHourlyUsd: MicroUsd.parse(event.newHourlyMicroUsd).toUsd(),
					effectiveAt: event.priceIncreaseAt,
				})
				.catch((error: unknown) =>
					this.logger.error(
						`Could not email the price increase of placement price ${event.placementPriceId}`,
						error
					)
				)
		);
	}

	@OnEvent(SnapshotEvents.CREATED)
	handleSnapshotCreated(event: SnapshotCreatedEvent): void {
		this.notificationEmitter.emitSnapshotCreated(event.snapshot);
	}

	@OnEvent(SnapshotEvents.STATE_UPDATED)
	handleSnapshotStateUpdated(event: SnapshotStateUpdatedEvent): void {
		this.notificationEmitter.emitSnapshotStateUpdated(
			event.snapshot,
			event.oldState,
			event.newState
		);
	}

	@OnEvent(SnapshotEvents.REMOVED)
	handleSnapshotRemoved(event: SnapshotRemovedEvent): void {
		this.notificationEmitter.emitSnapshotRemoved(event.snapshot);
	}

	@OnEvent(VolumeEvents.CREATED)
	handleVolumeCreated(event: VolumeCreatedEvent): void {
		this.notificationEmitter.emitVolumeCreated(event.volume);
	}

	@OnEvent(VolumeEvents.STATE_UPDATED)
	handleVolumeStateUpdated(event: VolumeStateUpdatedEvent): void {
		this.notificationEmitter.emitVolumeStateUpdated(
			event.volume,
			event.oldState,
			event.newState
		);
	}

	@OnEvent(VolumeEvents.LAST_USED_AT_UPDATED)
	handleVolumeLastUsedAtUpdated(event: VolumeLastUsedAtUpdatedEvent): void {
		this.notificationEmitter.emitVolumeLastUsedAtUpdated(event.volume);
	}

	@OnEvent(MachineEvents.CREATED)
	handleMachineCreated(event: MachineCreatedEvent): void {
		this.notificationEmitter.emitMachineCreated(event.machine);
	}

	@OnAsyncEvent({ event: MachineEvents.STATE_UPDATED })
	@IsolatedEntityManagerContext()
	async handleMachineStateUpdated(event: MachineStateUpdatedEvent) {
		this.notificationEmitter.emitMachineStateUpdated(
			event.machine,
			event.oldState,
			event.newState
		);
		const { id: machineId, organizationId } = event.machine;
		const state = event.newState;
		if (
			!organizationId ||
			state === event.oldState ||
			!isNoticedMachineState(state)
		) {
			return;
		}
		await enqueueMachineNoticeCheck(
			this.entityManager,
			{ organizationId, machineId, state },
			noticeKey(
				HostNoticeEvents.MACHINE_CHECK,
				machineId,
				state,
				(await databaseNow(this.entityManager)).getTime()
			),
			MACHINE_NOTICE_GRACE_SECONDS
		);
	}

	@OnEvent(MachineEvents.UNSCHEDULABLE_UPDATED)
	handleMachineUnschedulableUpdated(
		event: MachineUnschedulableUpdatedEvent
	): void {
		this.notificationEmitter.emitMachineUnschedulableUpdated(event.machine);
	}

	private async currentSandboxDto(sandboxId: string): Promise<SandboxDto> {
		const returnDestroyed = true;
		return SandboxDto.from(
			await this.sandboxService.findOne(sandboxId, returnDestroyed)
		);
	}
}
