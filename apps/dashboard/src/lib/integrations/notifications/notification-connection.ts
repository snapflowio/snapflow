/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Machine, Sandbox, Snapshot } from '@snapflow/api-client';
import { REALTIME_TOPIC } from '@snapflow/schemas/notification/constants/realtime.constants';
import type { QueryClient, QueryKey } from '@tanstack/svelte-query';
import { isOrganizationContextChanged } from '#lib/api/client/organization-context.ts';
import { notificationQueryKeys } from '#lib/api/notifications.ts';
import {
	createNotificationSocket,
	type NotificationSocket,
} from './notification-client.ts';

const INVALIDATION_WINDOW_MILLISECONDS = 250;
const RECONNECT_BASE_DELAY_MILLISECONDS = 1_000;
const RECONNECT_MAX_DELAY_MILLISECONDS = 30_000;
const SERVER_DISCONNECT_REASON = 'io server disconnect';

export interface NotificationHandlers {
	onSessionRejected: () => void;
}

export function openNotificationSocket(
	queryClient: QueryClient,
	organizationId: string | null,
	handlers: NotificationHandlers
): () => void {
	let closed = false;
	let dispose: (() => void) | null = null;
	let retryTimer: ReturnType<typeof setTimeout> | null = null;
	const load = async (attempt: number): Promise<void> => {
		retryTimer = null;
		try {
			const notificationSocket = await createNotificationSocket(organizationId);
			if (!closed) {
				dispose = connectNotificationSocket(
					notificationSocket,
					queryClient,
					handlers
				);
			}
		} catch {
			if (!closed) {
				retryTimer = setTimeout(
					() => void load(attempt + 1),
					reconnectDelay(attempt)
				);
			}
		}
	};
	void load(0);
	return () => {
		closed = true;
		if (retryTimer !== null) clearTimeout(retryTimer);
		dispose?.();
	};
}

function reconnectDelay(attempt: number): number {
	return (
		Math.random() *
		Math.min(
			RECONNECT_MAX_DELAY_MILLISECONDS,
			RECONNECT_BASE_DELAY_MILLISECONDS * 2 ** attempt
		)
	);
}

class InvalidationBatch {
	readonly #queryClient: QueryClient;
	readonly #pending = new Map<string, QueryKey>();
	#timer: ReturnType<typeof setTimeout> | null = null;

	constructor(queryClient: QueryClient) {
		this.#queryClient = queryClient;
	}

	add = (queryKeys: readonly QueryKey[]): void => {
		for (const queryKey of queryKeys) {
			this.#pending.set(JSON.stringify(queryKey), queryKey);
		}
		this.#timer ??= setTimeout(this.#flush, INVALIDATION_WINDOW_MILLISECONDS);
	};

	dispose(): void {
		if (this.#timer !== null) clearTimeout(this.#timer);
		this.#timer = null;
		this.#pending.clear();
	}

	#flush = (): void => {
		this.#timer = null;
		const queryKeys = [...this.#pending.values()];
		this.#pending.clear();
		for (const queryKey of queryKeys) {
			void this.#queryClient.invalidateQueries(
				{ queryKey },
				{ cancelRefetch: false }
			);
		}
	};
}

function connectNotificationSocket(
	notificationSocket: NotificationSocket,
	queryClient: QueryClient,
	{ onSessionRejected }: NotificationHandlers
): () => void {
	const batch = new InvalidationBatch(queryClient);
	const invalidateSandbox = (sandbox: Sandbox) =>
		batch.add(notificationQueryKeys.sandbox(sandbox));
	const invalidateSnapshot = (snapshot: Snapshot) =>
		batch.add(notificationQueryKeys.snapshot(snapshot));
	const invalidateVolume = () => batch.add(notificationQueryKeys.volume());
	const invalidateMachine = (machine: Machine) =>
		batch.add(notificationQueryKeys.machine(machine));

	let connectedBefore = false;
	let reconnectAttempt = 0;
	let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

	const scheduleReconnect = () => {
		if (reconnectTimer !== null) return;
		if (reconnectAttempt === 0) onSessionRejected();
		reconnectTimer = setTimeout(() => {
			reconnectTimer = null;
			notificationSocket.connect();
		}, reconnectDelay(reconnectAttempt));
		reconnectAttempt += 1;
	};

	notificationSocket.on('connect', () => {
		reconnectAttempt = 0;
		if (connectedBefore) void queryClient.invalidateQueries();
		connectedBefore = true;
	});
	notificationSocket.on('connect_error', (error) => {
		if ('data' in error && isOrganizationContextChanged(error.data)) {
			onSessionRejected();
			return;
		}
		if (!notificationSocket.active) scheduleReconnect();
	});
	notificationSocket.on('disconnect', (reason) => {
		if (reason === SERVER_DISCONNECT_REASON) scheduleReconnect();
	});
	notificationSocket.on(REALTIME_TOPIC.SANDBOX_CREATED, invalidateSandbox);
	notificationSocket.on(REALTIME_TOPIC.SANDBOX_STATE_UPDATED, (update) =>
		invalidateSandbox(update.sandbox)
	);
	notificationSocket.on(
		REALTIME_TOPIC.SANDBOX_DESIRED_STATE_UPDATED,
		(update) => invalidateSandbox(update.sandbox)
	);
	notificationSocket.on(
		REALTIME_TOPIC.SANDBOX_PRICE_INCREASE_SCHEDULED,
		(update) => {
			invalidateSandbox(update.sandbox);
			batch.add(notificationQueryKeys.sandboxPrice(update.sandbox));
		}
	);
	notificationSocket.on(REALTIME_TOPIC.FUNDING_NOTICE, () =>
		batch.add(notificationQueryKeys.funding())
	);
	notificationSocket.on(REALTIME_TOPIC.SNAPSHOT_CREATED, invalidateSnapshot);
	notificationSocket.on(REALTIME_TOPIC.SNAPSHOT_REMOVED, invalidateSnapshot);
	notificationSocket.on(REALTIME_TOPIC.SNAPSHOT_STATE_UPDATED, (update) =>
		invalidateSnapshot(update.snapshot)
	);
	notificationSocket.on(REALTIME_TOPIC.VOLUME_CREATED, invalidateVolume);
	notificationSocket.on(REALTIME_TOPIC.VOLUME_STATE_UPDATED, invalidateVolume);
	notificationSocket.on(
		REALTIME_TOPIC.VOLUME_LAST_USED_AT_UPDATED,
		invalidateVolume
	);
	notificationSocket.on(REALTIME_TOPIC.MACHINE_CREATED, invalidateMachine);
	notificationSocket.on(REALTIME_TOPIC.MACHINE_STATE_UPDATED, (update) =>
		invalidateMachine(update.machine)
	);
	notificationSocket.on(
		REALTIME_TOPIC.MACHINE_UNSCHEDULABLE_UPDATED,
		invalidateMachine
	);

	notificationSocket.connect();

	return () => {
		if (reconnectTimer !== null) clearTimeout(reconnectTimer);
		batch.dispose();
		notificationSocket.removeAllListeners();
		notificationSocket.disconnect();
	};
}
