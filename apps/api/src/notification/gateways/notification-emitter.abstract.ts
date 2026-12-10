/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	REALTIME_TOPIC,
	type RealtimeTopic,
} from '@snapflow/schemas/notification/constants/realtime.constants';
import type { FundingNoticeEvent } from '../../billing/events/funding-notice.event';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import type { MachineDto } from '../../machine/dto/machine.dto';
import { MachineState } from '../../machine/enums/machine-state.enum';
import type { SandboxDto } from '../../sandbox/dto/sandbox.dto';
import { SandboxDesiredState } from '../../sandbox/enums/sandbox-desired-state.enum';
import { SandboxState } from '../../sandbox/enums/sandbox-state.enum';
import type { SandboxPriceIncreaseScheduledEvent } from '../../sandbox/events/sandbox-price-increase-scheduled.event';
import type { SnapshotDto } from '../../snapshot/dto/snapshot.dto';
import { SnapshotState } from '../../snapshot/enums/snapshot-state.enum';
import type { VolumeDto } from '../../volume/dto/volume.dto';
import { VolumeState } from '../../volume/enums/volume-state.enum';
import {
	NOTIFICATION_ROOM_PREFIXES,
	REALTIME_TOPIC_RESOURCE,
} from '../constants/notification.constants';

export type NotificationCredential = Pick<
	OrganizationAuthContext['credential'],
	'type' | 'id'
>;

export interface NotificationBroadcast {
	emit(event: string, payload: unknown): unknown;
	disconnectSockets(close: boolean): void;
}

export function userRoom(userId: string): string {
	return `${NOTIFICATION_ROOM_PREFIXES.USER}:${userId}`;
}

export function organizationRoom(organizationId: string): string {
	return `${NOTIFICATION_ROOM_PREFIXES.ORGANIZATION}:${organizationId}`;
}

export function memberRoom(organizationId: string, userId: string): string {
	return `${NOTIFICATION_ROOM_PREFIXES.MEMBER}:${organizationId}:${userId}`;
}

export function resourceRoom(organizationId: string, resource: string): string {
	return `${NOTIFICATION_ROOM_PREFIXES.RESOURCE}:${organizationId}:${resource}`;
}

const ORGANIZATION_SCOPED_ROOM_PREFIXES = [
	NOTIFICATION_ROOM_PREFIXES.ORGANIZATION,
	NOTIFICATION_ROOM_PREFIXES.MEMBER,
	NOTIFICATION_ROOM_PREFIXES.RESOURCE,
].map((prefix) => `${prefix}:`);

export function isOrganizationScopedRoom(room: string): boolean {
	return ORGANIZATION_SCOPED_ROOM_PREFIXES.some((prefix) =>
		room.startsWith(prefix)
	);
}

export function credentialRoom(credential: NotificationCredential): string {
	return `${NOTIFICATION_ROOM_PREFIXES.CREDENTIAL}:${credential.type}:${credential.id}`;
}

export abstract class NotificationEmitter {
	protected abstract broadcast(room: string): NotificationBroadcast;

	emitSandboxCreated(sandbox: SandboxDto): void {
		this.emitToOrganization(
			sandbox.organizationId,
			REALTIME_TOPIC.SANDBOX_CREATED,
			sandbox
		);
	}

	emitSandboxStateUpdated(
		sandbox: SandboxDto,
		oldState: SandboxState,
		newState: SandboxState
	): void {
		this.emitToOrganization(
			sandbox.organizationId,
			REALTIME_TOPIC.SANDBOX_STATE_UPDATED,
			{
				sandbox,
				oldState,
				newState,
			}
		);
	}

	emitSandboxDesiredStateUpdated(
		sandbox: SandboxDto,
		oldDesiredState: SandboxDesiredState,
		newDesiredState: SandboxDesiredState
	): void {
		this.emitToOrganization(
			sandbox.organizationId,
			REALTIME_TOPIC.SANDBOX_DESIRED_STATE_UPDATED,
			{
				sandbox,
				oldDesiredState,
				newDesiredState,
			}
		);
	}

	emitSandboxPriceIncreaseScheduled(
		sandbox: SandboxDto,
		event: SandboxPriceIncreaseScheduledEvent
	): void {
		this.emitToOrganization(
			sandbox.organizationId,
			REALTIME_TOPIC.SANDBOX_PRICE_INCREASE_SCHEDULED,
			{
				sandbox,
				placementPriceId: event.placementPriceId,
				priceIncreaseAt: event.priceIncreaseAt,
				currentHourlyMicroUsd: event.currentHourlyMicroUsd,
				newHourlyMicroUsd: event.newHourlyMicroUsd,
			}
		);
	}

	emitFundingNotice(event: FundingNoticeEvent): void {
		this.emitToOrganization(
			event.organizationId,
			REALTIME_TOPIC.FUNDING_NOTICE,
			{
				noticeId: event.noticeId,
				observedAt: event.observedAt,
				...event.notice,
			}
		);
	}

	emitSnapshotCreated(snapshot: SnapshotDto): void {
		this.emitToOrganization(
			snapshot.organizationId,
			REALTIME_TOPIC.SNAPSHOT_CREATED,
			snapshot
		);
	}

	emitSnapshotStateUpdated(
		snapshot: SnapshotDto,
		oldState: SnapshotState,
		newState: SnapshotState
	): void {
		this.emitToOrganization(
			snapshot.organizationId,
			REALTIME_TOPIC.SNAPSHOT_STATE_UPDATED,
			{
				snapshot,
				oldState,
				newState,
			}
		);
	}

	emitSnapshotRemoved(snapshot: SnapshotDto): void {
		this.emitToOrganization(
			snapshot.organizationId,
			REALTIME_TOPIC.SNAPSHOT_REMOVED,
			snapshot
		);
	}

	emitVolumeCreated(volume: VolumeDto): void {
		this.emitToOrganization(
			volume.organizationId,
			REALTIME_TOPIC.VOLUME_CREATED,
			volume
		);
	}

	emitVolumeStateUpdated(
		volume: VolumeDto,
		oldState: VolumeState,
		newState: VolumeState
	): void {
		this.emitToOrganization(
			volume.organizationId,
			REALTIME_TOPIC.VOLUME_STATE_UPDATED,
			{
				volume,
				oldState,
				newState,
			}
		);
	}

	emitVolumeLastUsedAtUpdated(volume: VolumeDto): void {
		this.emitToOrganization(
			volume.organizationId,
			REALTIME_TOPIC.VOLUME_LAST_USED_AT_UPDATED,
			volume
		);
	}

	emitMachineCreated(machine: MachineDto): void {
		this.emitToOrganization(
			machine.organizationId,
			REALTIME_TOPIC.MACHINE_CREATED,
			machine
		);
	}

	emitMachineStateUpdated(
		machine: MachineDto,
		oldState: MachineState,
		newState: MachineState
	): void {
		this.emitToOrganization(
			machine.organizationId,
			REALTIME_TOPIC.MACHINE_STATE_UPDATED,
			{
				machine,
				oldState,
				newState,
			}
		);
	}

	emitMachineUnschedulableUpdated(machine: MachineDto): void {
		this.emitToOrganization(
			machine.organizationId,
			REALTIME_TOPIC.MACHINE_UNSCHEDULABLE_UPDATED,
			machine
		);
	}

	evictUser(userId: string): void {
		this.broadcast(userRoom(userId)).disconnectSockets(true);
	}

	evictOrganization(organizationId: string): void {
		this.broadcast(organizationRoom(organizationId)).disconnectSockets(true);
	}

	evictMember(organizationId: string, userId: string): void {
		this.broadcast(memberRoom(organizationId, userId)).disconnectSockets(true);
	}

	evictCredential(credential: NotificationCredential): void {
		this.broadcast(credentialRoom(credential)).disconnectSockets(true);
	}

	private emitToOrganization(
		organizationId: string | null | undefined,
		event: RealtimeTopic,
		payload: unknown
	): void {
		if (!organizationId) return;
		this.broadcast(
			resourceRoom(organizationId, REALTIME_TOPIC_RESOURCE[event])
		).emit(event, payload);
	}
}
