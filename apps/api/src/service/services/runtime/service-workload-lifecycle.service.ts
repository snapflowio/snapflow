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
import { isRestoring } from '../../../deployment/queries/running-restore.query';
import { Volume } from '../../../volume/entities/volume.entity';
import { VolumeCheckpointService } from '../../../volume/services/volume-checkpoint.service';
import { UNBUDGETED_START } from '../../../workload/constants/start-admission.constants';
import { GRACEFUL_STOP } from '../../../workload/constants/workload-stop.constants';
import {
	type StartSandboxDto,
	startSandboxSchema,
} from '../../../workload/dto/placement.dto';
import { Workload } from '../../../workload/entities/workload.entity';
import { WorkloadDesiredState } from '../../../workload/enums/workload-desired-state.enum';
import { WorkloadState } from '../../../workload/enums/workload-state.enum';
import { StateChangeInProgressException } from '../../../workload/exceptions/state-change-in-progress.exception';
import { WorkloadConflictException } from '../../../workload/exceptions/workload-conflict.exception';
import { WorkloadLifecycleService } from '../../../workload/services/lifecycle/workload-lifecycle.service';
import {
	SERVICE_DESTROY_SETTLE_SECONDS,
	SERVICE_ROLLOUT_POLL_MILLISECONDS,
	SERVICE_STATE_SETTLE_SECONDS,
} from '../../constants/service.constants';
import { SERVICE_ERRORS } from '../../exceptions/service-rule.exception';
import { serviceOwner } from '../../utils/service-owner.util';
import { ServiceWorkloadService } from './service-workload.service';

const STOPPED_DESIRED_STATES: ReadonlySet<WorkloadDesiredState> = new Set([
	WorkloadDesiredState.STOPPED,
	WorkloadDesiredState.ARCHIVED,
]);

const START_EXISTING: StartSandboxDto = startSandboxSchema.parse({});

function isUnsettled(error: unknown): boolean {
	return (
		error instanceof StateChangeInProgressException ||
		error instanceof WorkloadConflictException
	);
}

function startRequested(workload: Workload): boolean {
	return (
		workload.desiredState === WorkloadDesiredState.STARTED &&
		workload.pending === true &&
		!workload.pausedForPayment
	);
}

function assertNotRestoring({
	id,
}: Workload): (manager: EntityManager) => Promise<void> {
	return async (manager) => {
		if (await isRestoring(manager, id)) {
			throw SERVICE_ERRORS.restoreInProgress();
		}
	};
}

@Injectable()
export class ServiceWorkloadLifecycleService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly workloads: ServiceWorkloadService,
		private readonly lifecycle: WorkloadLifecycleService,
		private readonly volumes: VolumeCheckpointService
	) {}

	async destroy(
		workloads: readonly Workload[],
		signal?: AbortSignal
	): Promise<void> {
		for (const { id } of workloads) {
			await this.whenSettled(
				id,
				SERVICE_DESTROY_SETTLE_SECONDS,
				(workload) =>
					this.lifecycle.destroy(workload, assertNotRestoring(workload)),
				signal
			);
		}
	}

	async destroyAndWait(
		workloads: readonly Workload[],
		dataVolumeId: string | null,
		timeoutSeconds: number,
		signal: AbortSignal
	): Promise<void> {
		await this.destroy(workloads, signal);
		const polling = {
			timeoutMilliseconds: timeoutSeconds * MILLISECONDS_PER_SECOND,
			intervalMilliseconds: SERVICE_ROLLOUT_POLL_MILLISECONDS,
			signal,
		};
		const destroyed = await pollUntil(
			async () => (await this.areDestroyed(workloads)) || null,
			polling
		);
		const detached =
			!dataVolumeId ||
			(await pollUntil(
				async () => (await this.isDetached(dataVolumeId)) || null,
				polling
			));
		if (!destroyed || !detached) {
			throw SERVICE_ERRORS.previousNotStopped(timeoutSeconds);
		}
		if (dataVolumeId) await this.volumes.awaitIdle(dataVolumeId, signal);
	}

	async releaseAll(
		serviceId: string,
		dataVolumeId: string | null,
		timeoutSeconds: number,
		signal: AbortSignal
	): Promise<void> {
		const unreleased = await this.entityManager.fork().find(Workload, {
			...serviceOwner(serviceId),
			state: { $ne: WorkloadState.DESTROYED },
		});
		await this.destroyAndWait(unreleased, dataVolumeId, timeoutSeconds, signal);
	}

	async start(serviceId: string, signal?: AbortSignal): Promise<number> {
		const workloads = await this.workloads.live(serviceId);
		const errored = workloads.filter((workload) => workload.isErrored());
		for (const replica of workloads) {
			if (replica.isErrored()) continue;
			await this.whenSettled(
				replica.id,
				SERVICE_STATE_SETTLE_SECONDS,
				async (workload) => {
					if (startRequested(workload)) return;
					await this.lifecycle.start(
						workload,
						START_EXISTING,
						UNBUDGETED_START
					);
				},
				signal
			);
		}
		if (errored.length > 0) {
			throw SERVICE_ERRORS.replicasErrored(errored.length, workloads.length);
		}
		return workloads.length;
	}

	async assertNotRestoring(serviceId: string): Promise<void> {
		for (const workload of await this.workloads.live(serviceId)) {
			await assertNotRestoring(workload)(this.entityManager.fork());
		}
	}

	async stop(serviceId: string, signal?: AbortSignal): Promise<void> {
		for (const { id } of await this.workloads.live(serviceId)) {
			await this.whenSettled(
				id,
				SERVICE_STATE_SETTLE_SECONDS,
				async (workload) => {
					if (
						workload.isErrored() ||
						STOPPED_DESIRED_STATES.has(workload.desiredState)
					) {
						return;
					}
					await this.lifecycle.stop(workload, GRACEFUL_STOP, {
						assertStoppable: assertNotRestoring(workload),
					});
				},
				signal
			);
		}
	}

	private async areDestroyed(workloads: readonly Workload[]): Promise<boolean> {
		const remaining = await this.entityManager.fork().count(Workload, {
			id: { $in: workloads.map(({ id }) => id) },
			state: { $ne: WorkloadState.DESTROYED },
		});
		return remaining === 0;
	}

	private async isDetached(volumeId: string): Promise<boolean> {
		const { activeAttachmentId } = await this.entityManager
			.fork()
			.findOneOrFail(Volume, { id: volumeId });
		return !activeAttachmentId || activeAttachmentId === volumeId;
	}

	private async whenSettled(
		workloadId: string,
		timeoutSeconds: number,
		change: (workload: Workload) => Promise<unknown>,
		signal?: AbortSignal
	): Promise<void> {
		const settled = await pollUntil(
			async () => {
				const workload = await this.entityManager
					.fork()
					.findOne(Workload, { id: workloadId });
				if (
					!workload ||
					workload.desiredState === WorkloadDesiredState.DESTROYED
				) {
					return true;
				}
				try {
					await change(workload);
					return true;
				} catch (error) {
					if (!isUnsettled(error)) throw error;
					return null;
				}
			},
			{
				timeoutMilliseconds: timeoutSeconds * MILLISECONDS_PER_SECOND,
				intervalMilliseconds: SERVICE_ROLLOUT_POLL_MILLISECONDS,
				signal,
			}
		);
		if (!settled) throw SERVICE_ERRORS.stateChangeTimeout(timeoutSeconds);
	}
}
