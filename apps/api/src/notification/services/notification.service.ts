/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { REALTIME_TOPIC } from '@snapflow/schemas/notification/constants/realtime.constants';
import { AuthEvents } from '../../auth/constants/auth-events.constants';
import type { ApiKeyRevokedEvent } from '../../auth/events/api-key-revoked.event';
import type { SessionRevokedEvent } from '../../auth/events/session-revoked.event';
import { IsolatedEntityManagerContext } from '../../common/decorators/isolated-entity-manager-context.decorator';
import { OnAsyncEvent } from '../../common/decorators/on-async-event.decorator';
import { AUTH_CREDENTIAL_TYPES } from '../../common/types/organization-auth-context.types';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { MachineEvents } from '../../machine/constants/machine-events.constants';
import { MachineCreatedEvent } from '../../machine/events/machine-created.event';
import { MachineStateUpdatedEvent } from '../../machine/events/machine-state-updated.event';
import { MachineUnschedulableUpdatedEvent } from '../../machine/events/machine-unschedulable-updated.event';
import { OrganizationEvents } from '../../organization/constants/organization-events.constants';
import type { OrganizationActiveChangedEvent } from '../../organization/events/organization-active-changed.event';
import type { OrganizationAuthorizationChangedEvent } from '../../organization/events/organization-authorization-changed.event';
import type { OrganizationDeletedEvent } from '../../organization/events/organization-deleted.event';
import type { OrganizationMembershipChangedEvent } from '../../organization/events/organization-membership-changed.event';
import type { OrganizationRolesChangedEvent } from '../../organization/events/organization-roles-changed.event';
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
} from '../constants/notice.constants';
import { NotificationEmitter } from '../gateways/notification-emitter.abstract';
import { isNoticedMachineState } from '../utils/machine-notice.util';
import {
	enqueueMachineNoticeCheck,
	noticeKey,
} from '../utils/notice-outbox.util';

@Injectable()
export class NotificationService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly notificationEmitter: NotificationEmitter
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

	@OnEvent(OrganizationEvents.ROLES_CHANGED)
	handleOrganizationRolesChanged(event: OrganizationRolesChangedEvent): void {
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

	@OnEvent(OrganizationEvents.ACTIVE_CHANGED)
	handleActiveOrganizationChanged(event: OrganizationActiveChangedEvent): void {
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

	@OnEvent(VolumeEvents.CREATED)
	handleVolumeCreated({ volume }: VolumeCreatedEvent): void {
		this.notificationEmitter.emitRealtime(
			volume.organizationId,
			REALTIME_TOPIC.VOLUME_CREATED,
			{ volumeId: volume.id }
		);
	}

	@OnEvent(VolumeEvents.STATE_UPDATED)
	handleVolumeStateUpdated({
		volume,
		oldState,
		newState,
	}: VolumeStateUpdatedEvent): void {
		this.notificationEmitter.emitRealtime(
			volume.organizationId,
			REALTIME_TOPIC.VOLUME_STATE_UPDATED,
			{ volumeId: volume.id, oldState, newState }
		);
	}

	@OnEvent(VolumeEvents.LAST_USED_AT_UPDATED)
	handleVolumeLastUsedAtUpdated({
		volume,
	}: VolumeLastUsedAtUpdatedEvent): void {
		this.notificationEmitter.emitRealtime(
			volume.organizationId,
			REALTIME_TOPIC.VOLUME_LAST_USED_AT_UPDATED,
			{ volumeId: volume.id }
		);
	}

	@OnEvent(MachineEvents.CREATED)
	handleMachineCreated({ machine }: MachineCreatedEvent): void {
		this.notificationEmitter.emitRealtime(
			machine.organizationId,
			REALTIME_TOPIC.MACHINE_CREATED,
			machine
		);
	}

	@OnAsyncEvent({ event: MachineEvents.STATE_UPDATED })
	@IsolatedEntityManagerContext()
	async handleMachineStateUpdated(event: MachineStateUpdatedEvent) {
		const { id: machineId, organizationId } = event.machine;
		const state = event.newState;
		this.notificationEmitter.emitRealtime(
			organizationId,
			REALTIME_TOPIC.MACHINE_STATE_UPDATED,
			{ machine: event.machine, oldState: event.oldState, newState: state }
		);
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
	handleMachineUnschedulableUpdated({
		machine,
	}: MachineUnschedulableUpdatedEvent): void {
		this.notificationEmitter.emitRealtime(
			machine.organizationId,
			REALTIME_TOPIC.MACHINE_UNSCHEDULABLE_UPDATED,
			machine
		);
	}
}
