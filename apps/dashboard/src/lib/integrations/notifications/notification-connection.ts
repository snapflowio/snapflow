/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Machine } from '@snapflow/api-client';
import { LogSourceKind } from '@snapflow/schemas/log/enums/log-source-kind.enum';
import { REALTIME_TOPIC } from '@snapflow/schemas/notification/constants/realtime.constants';
import type {
	DeploymentReference,
	EnvironmentReference,
	ProjectReference,
	SandboxReference,
	ServiceReference,
	SnapshotReference,
} from '@snapflow/schemas/notification/types/realtime-broadcast.types';
import type { QueryClient, QueryKey } from '@tanstack/svelte-query';
import { secondFactorPurpose } from '#lib/api/auth/second-factor.ts';
import { secondFactorStepUp } from '#lib/api/auth/second-factor-step-up.svelte.ts';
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
	let missedEvents = false;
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
					handlers,
					missedEvents
				);
			}
		} catch {
			missedEvents = true;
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
		this.#schedule();
	};

	dispose(): void {
		if (this.#timer !== null) clearTimeout(this.#timer);
		this.#timer = null;
		this.#pending.clear();
	}

	#schedule(): void {
		if (this.#pending.size === 0) return;
		this.#timer ??= setTimeout(this.#flush, INVALIDATION_WINDOW_MILLISECONDS);
	}

	#flush = (): void => {
		this.#timer = null;
		const idle = [...this.#pending].filter(
			([, queryKey]) => this.#queryClient.isFetching({ queryKey }) === 0
		);
		for (const [id, queryKey] of idle) {
			this.#pending.delete(id);
			void this.#queryClient.invalidateQueries(
				{ queryKey },
				{ cancelRefetch: false }
			);
		}
		this.#schedule();
	};
}

function subscribeDeployTopics(
	notificationSocket: NotificationSocket,
	batch: InvalidationBatch
): void {
	const invalidateProject = ({ projectId }: ProjectReference) =>
		batch.add(notificationQueryKeys.project(projectId));
	const invalidateEnvironment = ({
		environmentId,
		projectId,
	}: EnvironmentReference) =>
		batch.add(notificationQueryKeys.environment(environmentId, projectId));
	const invalidateService = ({ serviceId }: ServiceReference) =>
		batch.add(notificationQueryKeys.service(serviceId));
	const invalidateDeployment = ({ deploymentId }: DeploymentReference) =>
		batch.add(notificationQueryKeys.deployment(deploymentId));

	notificationSocket.on(REALTIME_TOPIC.PROJECT_CREATED, invalidateProject);
	notificationSocket.on(REALTIME_TOPIC.PROJECT_UPDATED, invalidateProject);
	notificationSocket.on(REALTIME_TOPIC.PROJECT_REMOVED, invalidateProject);
	notificationSocket.on(
		REALTIME_TOPIC.ENVIRONMENT_CREATED,
		invalidateEnvironment
	);
	notificationSocket.on(
		REALTIME_TOPIC.ENVIRONMENT_UPDATED,
		invalidateEnvironment
	);
	notificationSocket.on(
		REALTIME_TOPIC.ENVIRONMENT_REMOVED,
		invalidateEnvironment
	);
	notificationSocket.on(REALTIME_TOPIC.SERVICE_CREATED, invalidateService);
	notificationSocket.on(REALTIME_TOPIC.SERVICE_UPDATED, invalidateService);
	notificationSocket.on(REALTIME_TOPIC.SERVICE_REMOVED, invalidateService);
	notificationSocket.on(
		REALTIME_TOPIC.DEPLOYMENT_CREATED,
		invalidateDeployment
	);
	notificationSocket.on(
		REALTIME_TOPIC.DEPLOYMENT_UPDATED,
		invalidateDeployment
	);
	notificationSocket.on(
		REALTIME_TOPIC.DEPLOYMENT_REMOVED,
		invalidateDeployment
	);
	notificationSocket.on(REALTIME_TOPIC.LOG_APPENDED, (source) => {
		if (source.sourceKind === LogSourceKind.DEPLOYMENT) {
			batch.add(notificationQueryKeys.deploymentLogs(source.sourceId));
		} else if (source.serviceId !== null) {
			batch.add(notificationQueryKeys.serviceLogs(source.serviceId));
		} else if (source.sandboxId !== null) {
			batch.add(notificationQueryKeys.sandboxLogs(source.sandboxId));
		}
	});
}

function connectNotificationSocket(
	notificationSocket: NotificationSocket,
	queryClient: QueryClient,
	{ onSessionRejected }: NotificationHandlers,
	missedEarlierEvents: boolean
): () => void {
	const batch = new InvalidationBatch(queryClient);
	const invalidateSandbox = ({ sandboxId }: SandboxReference) =>
		batch.add(notificationQueryKeys.sandbox(sandboxId));
	const invalidateSnapshot = ({ snapshotId }: SnapshotReference) =>
		batch.add(notificationQueryKeys.snapshot(snapshotId));
	const invalidateVolume = () => batch.add(notificationQueryKeys.volume());
	const invalidateMachine = (machine: Machine) =>
		batch.add(notificationQueryKeys.machine(machine));

	let disposed = false;
	let missedEvents = missedEarlierEvents;
	let reconnectAttempt = 0;
	let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

	const scheduleReconnect = () => {
		if (reconnectTimer !== null) return;
		reconnectTimer = setTimeout(() => {
			reconnectTimer = null;
			notificationSocket.connect();
		}, reconnectDelay(reconnectAttempt));
		reconnectAttempt += 1;
	};

	notificationSocket.on('connect', () => {
		reconnectAttempt = 0;
		if (missedEvents) void queryClient.invalidateQueries();
		missedEvents = false;
	});
	notificationSocket.on('connect_error', (error) => {
		missedEvents = true;
		const refusal = 'data' in error ? error.data : null;
		const purpose = secondFactorPurpose(refusal);
		if (purpose) {
			void secondFactorStepUp.request(purpose).then((verified) => {
				if (verified && !disposed) notificationSocket.connect();
			});
			return;
		}
		const organizationChanged = isOrganizationContextChanged(refusal);
		if (notificationSocket.active && !organizationChanged) return;
		if (reconnectAttempt === 0 || organizationChanged) onSessionRejected();
		scheduleReconnect();
	});
	notificationSocket.on('disconnect', (reason) => {
		missedEvents = true;
		if (reason !== SERVER_DISCONNECT_REASON) return;
		onSessionRejected();
		scheduleReconnect();
	});
	notificationSocket.on(REALTIME_TOPIC.SANDBOX_CREATED, invalidateSandbox);
	notificationSocket.on(
		REALTIME_TOPIC.SANDBOX_STATE_UPDATED,
		invalidateSandbox
	);
	notificationSocket.on(
		REALTIME_TOPIC.SANDBOX_DESIRED_STATE_UPDATED,
		invalidateSandbox
	);
	notificationSocket.on(
		REALTIME_TOPIC.SANDBOX_ENVIRONMENT_UPDATED,
		invalidateSandbox
	);
	notificationSocket.on(
		REALTIME_TOPIC.SANDBOX_PRICE_INCREASE_SCHEDULED,
		(update) => {
			invalidateSandbox(update);
			batch.add(notificationQueryKeys.sandboxPrice(update.sandboxId));
		}
	);
	notificationSocket.on(REALTIME_TOPIC.FUNDING_NOTICE, () =>
		batch.add(notificationQueryKeys.funding())
	);
	notificationSocket.on(REALTIME_TOPIC.SNAPSHOT_CREATED, invalidateSnapshot);
	notificationSocket.on(REALTIME_TOPIC.SNAPSHOT_REMOVED, invalidateSnapshot);
	notificationSocket.on(
		REALTIME_TOPIC.SNAPSHOT_STATE_UPDATED,
		invalidateSnapshot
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
	subscribeDeployTopics(notificationSocket, batch);

	notificationSocket.connect();

	return () => {
		disposed = true;
		if (reconnectTimer !== null) clearTimeout(reconnectTimer);
		batch.dispose();
		notificationSocket.removeAllListeners();
		notificationSocket.disconnect();
	};
}
