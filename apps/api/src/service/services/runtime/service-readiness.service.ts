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
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import { pollUntil } from '../../../common/utils/concurrency/poll-until.util';
import type { WorkloadContainerStatus } from '../../../machine/dto/contract/workload-observed-status.dto';
import { Workload } from '../../../workload/entities/workload.entity';
import { WorkloadDesiredState } from '../../../workload/enums/workload-desired-state.enum';
import { WorkloadState } from '../../../workload/enums/workload-state.enum';
import { WorkloadContainerService } from '../../../workload/services/runtime/workload-container.service';
import type { WorkloadPodSource } from '../../../workload/utils/runtime/workload-runtime-spec.util';
import {
	NEW_VERSION_RESTART_LIMIT,
	SERVICE_ROLLOUT_POLL_MILLISECONDS,
} from '../../constants/service.constants';
import { SERVICE_ERRORS } from '../../exceptions/service-rule.exception';
import {
	containerCondition,
	hasContainerFailed,
	healthRequiredContainers,
	isContainerUnhealthy,
} from '../../utils/readiness/container-readiness.util';
import { HealthCheckProgress } from '../../utils/readiness/health-progress.util';
import { readinessTimeoutSeconds } from '../../utils/readiness/readiness-timeout.util';
import {
	isReady,
	isStarted,
} from '../../utils/readiness/workload-readiness.util';
import { ServiceTelemetryService } from './service-telemetry.service';

const FAILED_WORKLOAD_STATES: ReadonlySet<WorkloadState> = new Set([
	WorkloadState.ERROR,
	WorkloadState.BUILD_FAILED,
]);

type ContainerObserver = (
	statuses: readonly WorkloadContainerStatus[]
) => Promise<void>;

function ignoreContainers(): Promise<void> {
	return Promise.resolve();
}

interface NewVersionRun {
	signal: AbortSignal;
	log(lines: readonly string[]): Promise<void>;
}

function hasEnded({
	state,
	desiredState,
	terminationReason,
}: Workload): boolean {
	return (
		state === WorkloadState.STOPPED &&
		desiredState === WorkloadDesiredState.STOPPED &&
		terminationReason !== null
	);
}

function assertNoneFailed(workloads: readonly Workload[]): void {
	const failed = workloads.find(({ state }) =>
		FAILED_WORKLOAD_STATES.has(state)
	);
	if (failed) {
		throw SERVICE_ERRORS.workloadFailed(failed.errorReason ?? failed.state);
	}
	const ended = workloads.find(hasEnded);
	if (ended) {
		throw SERVICE_ERRORS.workloadEnded(
			ended.errorReason ?? ended.terminationMessage ?? ended.state
		);
	}
}

@Injectable()
export class ServiceReadinessService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly containers: WorkloadContainerService,
		private readonly telemetry: ServiceTelemetryService
	) {}

	async awaitNewReady(
		created: readonly Workload[],
		pod: WorkloadPodSource,
		{ signal, log }: NewVersionRun
	): Promise<void> {
		try {
			const progress = new HealthCheckProgress(pod, log);
			await progress.start();
			await this.awaitReady(created, pod, signal, (statuses) =>
				progress.observe(statuses)
			);
		} catch (error) {
			if (!signal.aborted) {
				await log(
					await this.telemetry.failedOutput(created.map(({ id }) => id))
				);
			}
			throw error;
		}
	}

	async awaitReady(
		workloads: readonly Workload[],
		pod: WorkloadPodSource,
		signal: AbortSignal,
		observe: ContainerObserver = ignoreContainers
	): Promise<void> {
		const workloadIds = workloads.map(({ id }) => id);
		const healthRequired = healthRequiredContainers(pod);
		const singleContainer = pod.spec.containers.length === 1;
		await this.waitFor(
			workloadIds,
			isReady,
			readinessTimeoutSeconds(pod),
			signal,
			async () =>
				observe(
					await this.assertContainersWell(
						workloadIds,
						healthRequired,
						singleContainer
					)
				)
		);
	}

	awaitStarted(
		workloadIds: readonly string[],
		timeoutSeconds: number,
		signal: AbortSignal
	): Promise<void> {
		return this.waitFor(workloadIds, isStarted, timeoutSeconds, signal);
	}

	private async waitFor(
		workloadIds: readonly string[],
		done: (workload: Workload) => boolean,
		timeoutSeconds: number,
		signal: AbortSignal,
		observeContainers: () => Promise<void> = ignoreContainers
	): Promise<void> {
		const finished = await pollUntil(
			async (restartTimeout) => {
				const workloads = await this.entityManager
					.fork()
					.find(Workload, { id: { $in: [...workloadIds] } });
				assertNoneFailed(workloads);
				await observeContainers();
				if (workloads.every(done)) return true;
				if (workloads.some(({ state }) => state === WorkloadState.CREATING)) {
					restartTimeout();
				}
				return null;
			},
			{
				timeoutMilliseconds: timeoutSeconds * MILLISECONDS_PER_SECOND,
				intervalMilliseconds: SERVICE_ROLLOUT_POLL_MILLISECONDS,
				signal,
			}
		);
		if (!finished) throw SERVICE_ERRORS.readinessTimeout(timeoutSeconds);
	}

	private async assertContainersWell(
		workloadIds: readonly string[],
		healthRequired: ReadonlySet<string>,
		singleContainer: boolean
	): Promise<WorkloadContainerStatus[]> {
		const statuses = [
			...(await this.containers.statuses(workloadIds)).values(),
		].flat();
		const looping =
			singleContainer &&
			statuses.find(({ restarts }) => restarts >= NEW_VERSION_RESTART_LIMIT);
		if (looping) {
			throw SERVICE_ERRORS.containerEnded(
				looping.name,
				containerCondition(looping)
			);
		}
		const ended = statuses.find(hasContainerFailed);
		if (ended) {
			throw SERVICE_ERRORS.containerEnded(
				ended.name,
				containerCondition(ended)
			);
		}
		const unhealthy = statuses.find(
			(status) =>
				healthRequired.has(status.name) && isContainerUnhealthy(status)
		);
		if (unhealthy) {
			throw SERVICE_ERRORS.containerUnhealthy(
				unhealthy.name,
				unhealthy.healthFailure ?? containerCondition(unhealthy)
			);
		}
		return statuses;
	}
}
