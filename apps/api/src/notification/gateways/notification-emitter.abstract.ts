/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { RealtimeTopic } from '@snapflow/schemas/notification/constants/realtime.constants';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import {
	NOTIFICATION_ROOM_PREFIXES,
	REALTIME_TOPIC_RESOURCE,
	type RealtimeResource,
} from '../constants/notification.constants';
import type { RealtimeBroadcast } from '../types/realtime-broadcast.types';
import { realtimeBroadcastResource } from '../utils/realtime-broadcast.util';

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

	emitRealtime(
		organizationId: string | null | undefined,
		topic: RealtimeTopic,
		payload: unknown
	): void {
		this.emitToResource(
			organizationId,
			REALTIME_TOPIC_RESOURCE[topic],
			topic,
			payload
		);
	}

	emitBroadcast(organizationId: string, broadcast: RealtimeBroadcast): void {
		this.emitToResource(
			organizationId,
			realtimeBroadcastResource(broadcast),
			broadcast.topic,
			broadcast.data
		);
	}

	private emitToResource(
		organizationId: string | null | undefined,
		resource: RealtimeResource,
		topic: RealtimeTopic,
		payload: unknown
	): void {
		if (!organizationId) return;
		this.broadcast(resourceRoom(organizationId, resource)).emit(topic, payload);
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
}
