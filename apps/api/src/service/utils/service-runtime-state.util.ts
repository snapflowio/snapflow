/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ServiceRuntimeState } from '@snapflow/schemas/service/enums/service-runtime-state.enum';
import { WorkloadTerminationReason } from '@snapflow/schemas/workload/enums/workload-termination-reason.enum';
import type { WorkloadContainerStatus } from '../../machine/dto/contract/workload-observed-status.dto';
import type { Workload } from '../../workload/entities/workload.entity';
import { ContainerHealth } from '../../workload/enums/container-health.enum';
import { ContainerState } from '../../workload/enums/container-state.enum';
import { WorkloadState } from '../../workload/enums/workload-state.enum';
import { awaitsAutomaticRestart } from '../../workload/utils/state/automatic-restart.util';
import { isUnexpectedTermination } from '../../workload/utils/state/workload-termination.util';
import { CRASH_LOOP_RESTART_ATTEMPTS } from '../constants/container-health.constants';

export const RUNTIME_REPLICA_FIELDS = [
	'id',
	'state',
	'desiredState',
	'pausedForPayment',
	'fundsStoppedAt',
	'stopRequest',
	'errorReason',
	'terminationReason',
	'terminationMessage',
] as const satisfies readonly (keyof Workload)[];

export interface RuntimeReplica extends Pick<Workload, 'id'> {
	workload: Pick<Workload, (typeof RUNTIME_REPLICA_FIELDS)[number]>;
	containers: readonly WorkloadContainerStatus[];
}

const RUNTIME_STATE_BY_WORKLOAD_STATE: ReadonlyMap<
	WorkloadState,
	ServiceRuntimeState
> = new Map([
	[WorkloadState.STARTED, ServiceRuntimeState.RUNNING],
	[WorkloadState.STOPPED, ServiceRuntimeState.STOPPED],
	[WorkloadState.STOPPING, ServiceRuntimeState.STOPPED],
	[WorkloadState.PAUSED, ServiceRuntimeState.STOPPED],
	[WorkloadState.ARCHIVED, ServiceRuntimeState.STOPPED],
	[WorkloadState.ARCHIVING, ServiceRuntimeState.STOPPED],
	[WorkloadState.DESTROYED, ServiceRuntimeState.STOPPED],
	[WorkloadState.DESTROYING, ServiceRuntimeState.STOPPED],
	[WorkloadState.ERROR, ServiceRuntimeState.CRASHED],
	[WorkloadState.BUILD_FAILED, ServiceRuntimeState.CRASHED],
	[WorkloadState.MACHINE_UNAVAILABLE, ServiceRuntimeState.MACHINE_UNAVAILABLE],
]);

const IMPAIRED_STATES = [
	ServiceRuntimeState.DEGRADED,
	ServiceRuntimeState.UNHEALTHY,
	ServiceRuntimeState.STOPPED_FOR_FUNDS,
	ServiceRuntimeState.MACHINE_UNAVAILABLE,
	ServiceRuntimeState.CRASHED,
] as const;

const NOT_RUNNING_STATE_PRIORITY = [
	ServiceRuntimeState.STOPPED_FOR_FUNDS,
	ServiceRuntimeState.MACHINE_UNAVAILABLE,
	ServiceRuntimeState.CRASHED,
	ServiceRuntimeState.UNHEALTHY,
	ServiceRuntimeState.STARTING,
] as const;

function becameUnhealthy({
	health,
	readyAt,
}: WorkloadContainerStatus): boolean {
	return health === ContainerHealth.UNHEALTHY && readyAt !== undefined;
}

function isCrash(
	reason: WorkloadTerminationReason | null | undefined
): boolean {
	return (
		reason !== WorkloadTerminationReason.KILLED_AFTER_GRACE &&
		isUnexpectedTermination(reason)
	);
}

function isCompleted({ state, termination }: WorkloadContainerStatus): boolean {
	return (
		state === ContainerState.EXITED &&
		termination?.reason === WorkloadTerminationReason.COMPLETED
	);
}

function isContainerCrashed(status: WorkloadContainerStatus): boolean {
	const { state, restartAttempts, termination } = status;
	return (
		!isCompleted(status) &&
		(restartAttempts >= CRASH_LOOP_RESTART_ATTEMPTS ||
			(state === ContainerState.EXITED && isCrash(termination?.reason)))
	);
}

function isContainerServing({
	state,
	readyAt,
}: WorkloadContainerStatus): boolean {
	return state === ContainerState.RUNNING && readyAt !== undefined;
}

function startedState(
	containers: readonly WorkloadContainerStatus[]
): ServiceRuntimeState {
	const kept = containers.filter((status) => !isCompleted(status));
	const impaired = kept.filter(
		(status) => isContainerCrashed(status) || becameUnhealthy(status)
	);
	if (impaired.length === 0) {
		return kept.length > 0 && kept.every(isContainerServing)
			? ServiceRuntimeState.RUNNING
			: ServiceRuntimeState.STARTING;
	}
	if (impaired.length < kept.length) return ServiceRuntimeState.DEGRADED;
	return impaired.every(isContainerCrashed)
		? ServiceRuntimeState.CRASHED
		: ServiceRuntimeState.UNHEALTHY;
}

function stoppedState(
	workload: RuntimeReplica['workload']
): ServiceRuntimeState {
	if (awaitsAutomaticRestart(workload)) return ServiceRuntimeState.STARTING;
	return workload.stopRequest === null && isCrash(workload.terminationReason)
		? ServiceRuntimeState.CRASHED
		: ServiceRuntimeState.STOPPED;
}

function replicaRuntimeState({
	workload,
	containers,
}: RuntimeReplica): ServiceRuntimeState {
	const state =
		RUNTIME_STATE_BY_WORKLOAD_STATE.get(workload.state) ??
		ServiceRuntimeState.STARTING;
	if (
		workload.pausedForPayment ||
		(workload.fundsStoppedAt && state === ServiceRuntimeState.STOPPED)
	) {
		return ServiceRuntimeState.STOPPED_FOR_FUNDS;
	}
	switch (workload.state) {
		case WorkloadState.STARTED:
			return startedState(containers);
		case WorkloadState.STOPPED:
			return stoppedState(workload);
		default:
			return state;
	}
}

export function crashReason(
	replicas: readonly RuntimeReplica[]
): string | null {
	for (const { workload, containers } of replicas) {
		const reason =
			workload.errorReason ??
			workload.terminationMessage ??
			containers.find(isContainerCrashed)?.termination?.message;
		if (reason) return reason;
	}
	return null;
}

export function serviceRuntimeState(
	replicas: readonly RuntimeReplica[],
	reachable: boolean
): ServiceRuntimeState {
	const states = new Set(replicas.map(replicaRuntimeState));
	const running =
		states.has(ServiceRuntimeState.RUNNING) ||
		states.has(ServiceRuntimeState.DEGRADED);
	if (running) {
		if (IMPAIRED_STATES.some((state) => states.has(state))) {
			return ServiceRuntimeState.DEGRADED;
		}
		return reachable
			? ServiceRuntimeState.RUNNING
			: ServiceRuntimeState.UNREACHABLE;
	}
	return (
		NOT_RUNNING_STATE_PRIORITY.find((state) => states.has(state)) ??
		ServiceRuntimeState.STOPPED
	);
}
