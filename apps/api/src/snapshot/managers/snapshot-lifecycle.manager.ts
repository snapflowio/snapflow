/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { CreateRequestContext } from '@mikro-orm/decorators/legacy';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { MILLISECONDS_PER_MINUTE } from '@snapflow/schemas/common/constants/time.constants';
import { BUILDER_RESOURCES } from '../../build/constants/build.constants';
import { IsolatedEntityManagerContext } from '../../common/decorators/isolated-entity-manager-context.decorator';
import { OnAsyncEvent } from '../../common/decorators/on-async-event.decorator';
import { settleSequentially } from '../../common/utils/concurrency/sequential-async.util';
import { isRetryableWorkerError } from '../../common/utils/error/classify-exception.util';
import { errorMessage } from '../../common/utils/error/error.util';
import { sanitizeWorkerError } from '../../common/utils/error/sanitize-worker-error.util';
import { millisecondsBetween } from '../../common/utils/time.util';
import { RedisLockProvider } from '../../infra/redis/providers/redis-lock.provider';
import { Machine } from '../../machine/entities/machine.entity';
import { CpuClass } from '../../machine/enums/cpu-class.enum';
import { MachineState } from '../../machine/enums/machine-state.enum';
import { MachineService } from '../../machine/services/machine.service';
import { machineRetired } from '../../machine/utils/machine-lock.util';
import { hypervisorAvailable } from '../../machine/utils/machine-tenancy.util';
import { findCurrentMachineAssessment } from '../../marketplace/queries/machine-assessment.query';
import { MachineSchedulingService } from '../../placement/services/machine-scheduling.service';
import { trustedPlatformPlacement } from '../../placement/utils/workload-placement.util';
import { WORKLOAD_WORKER_LIMITS } from '../../workload/constants/workload.constants';
import {
	SNAPSHOT_CREATING_STATES,
	SNAPSHOT_PUBLISHING_STATES,
} from '../constants/snapshot.constants';
import { SnapshotEvents } from '../constants/snapshot-events.constants';
import { Snapshot } from '../entities/snapshot.entity';
import { SnapshotState } from '../enums/snapshot-state.enum';
import { SnapshotActivatedEvent } from '../events/snapshot-activated.event';
import { SnapshotCreatedEvent } from '../events/snapshot-created.event';
import { hasLivePublicationJob } from '../queries/snapshot-maintenance.query';
import { SnapshotRepository } from '../repositories/snapshot.repository';
import { SnapshotPublicationService } from '../services/creation/snapshot-publication.service';
import { SnapshotActivationService } from '../services/distribution/snapshot-activation.service';
import { withinPlacementWindow } from '../utils/snapshot-placement-retry.util';

const SNAPSHOT_STATE_LOCK_TTL_SECONDS = 60;
const PUBLICATION_TIMEOUT_MS = 60 * MILLISECONDS_PER_MINUTE;
const PUBLICATION_TIMEOUT_REASON =
	'Timeout publishing snapshot on its initial machine';
const PLACEMENT_TIMEOUT_REASON =
	'No machine became available to create the snapshot';
const SNAPSHOT_BUILDER_SHAPE = {
	cpu: BUILDER_RESOURCES.cpu,
	memoryGiB: BUILDER_RESOURCES.memory,
	diskGiB: BUILDER_RESOURCES.disk,
} as const;
const SNAPSHOT_INTERNAL_ERROR_REASON =
	'Snapshot creation failed because of an internal error';

@Injectable()
export class SnapshotLifecycleManager {
	private readonly logger = new Logger(SnapshotLifecycleManager.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly snapshotRepository: SnapshotRepository,
		private readonly machineService: MachineService,
		private readonly machineScheduling: MachineSchedulingService,
		private readonly publication: SnapshotPublicationService,
		private readonly activation: SnapshotActivationService,
		private readonly redisLockProvider: RedisLockProvider
	) {}

	get em(): EntityManager {
		return this.entityManager;
	}

	@CreateRequestContext()
	async checkSnapshotState(): Promise<void> {
		const snapshots = [
			...(await this.creatingSnapshots([SnapshotState.PENDING])),
			...(await this.creatingSnapshots(SNAPSHOT_PUBLISHING_STATES)),
		];
		const results = await settleSequentially(snapshots, (snapshot) =>
			this.syncSnapshotState(snapshot.id)
		);
		for (const [index, result] of results.entries()) {
			if (result.status === 'rejected') {
				this.logger.error(
					`Error syncing snapshot state for snapshot ${snapshots[index].id}: ${errorMessage(result.reason)}`
				);
			}
		}
	}

	private creatingSnapshots(
		states: readonly SnapshotState[]
	): Promise<Snapshot[]> {
		return this.entityManager.find(
			Snapshot,
			{ state: { $in: [...states] } },
			{
				orderBy: { updatedAt: 'ASC', id: 'ASC' },
				limit: WORKLOAD_WORKER_LIMITS.snapshotBatchSize,
			}
		);
	}

	async syncSnapshotState(snapshotId: string): Promise<void> {
		await this.redisLockProvider.runExclusive(
			`sync-snapshot-state-${snapshotId}`,
			SNAPSHOT_STATE_LOCK_TTL_SECONDS,
			async () => {
				const snapshot = await this.entityManager.findOne(
					Snapshot,
					{ id: snapshotId, state: { $in: SNAPSHOT_CREATING_STATES } },
					{ populate: ['buildInfo'] }
				);
				if (!snapshot) return;
				const pending = snapshot.state === SnapshotState.PENDING;
				try {
					await this.advance(snapshot);
				} catch (error) {
					if (this.retries(snapshot, pending, error)) {
						this.logger.warn(
							`Transient error advancing snapshot ${snapshot.id}, retrying on the next sweep: ${errorMessage(error)}`
						);
						return;
					}
					this.logger.error(
						`Snapshot ${snapshot.id} failed: ${errorMessage(error)}`
					);
					await this.snapshotRepository.failCreation(
						snapshot.id,
						pending && snapshot.buildInfo
							? SnapshotState.BUILD_FAILED
							: SnapshotState.ERROR,
						sanitizeWorkerError(error, SNAPSHOT_INTERNAL_ERROR_REASON)
					);
				}
			}
		);
	}

	private retries(
		snapshot: Snapshot,
		pending: boolean,
		error: unknown
	): boolean {
		return (
			isRetryableWorkerError(error) &&
			(!pending || withinPlacementWindow(snapshot))
		);
	}

	private async advance(snapshot: Snapshot): Promise<void> {
		if (snapshot.state === SnapshotState.PENDING) {
			await this.start(snapshot);
			return;
		}
		if (
			millisecondsBetween(snapshot.updatedAt, new Date()) >
				PUBLICATION_TIMEOUT_MS &&
			!(await hasLivePublicationJob(this.entityManager, snapshot))
		) {
			await this.settlePublicationTimeout(snapshot);
			return;
		}
		await this.activation.activateIfHeld(snapshot);
	}

	private async settlePublicationTimeout(snapshot: Snapshot): Promise<void> {
		if (
			withinPlacementWindow(snapshot) &&
			!(await this.initialMachineReady(snapshot))
		) {
			this.logger.warn(
				`Initial machine ${snapshot.initialMachineId} of snapshot ${snapshot.id} is not ready; placing the snapshot again`
			);
			await this.snapshotRepository.releaseInitialMachine(snapshot.id, [
				snapshot.state,
			]);
			return;
		}
		await this.snapshotRepository.failCreation(
			snapshot.id,
			SnapshotState.ERROR,
			PUBLICATION_TIMEOUT_REASON
		);
	}

	private async initialMachineReady(snapshot: Snapshot): Promise<boolean> {
		if (!snapshot.initialMachineId) return false;
		const machine = await this.entityManager.findOne(
			Machine,
			{ id: snapshot.initialMachineId },
			{ fields: ['state'] }
		);
		return machine?.state === MachineState.READY;
	}

	private async start(snapshot: Snapshot): Promise<void> {
		const machine = await this.initialMachine(snapshot);
		if (!machine) {
			await this.awaitPlacement(snapshot);
			return;
		}
		const { state, dispatch } = await this.publication.prepareStart(
			snapshot,
			machine
		);
		await this.entityManager.transactional(async () => {
			if (await this.leavePending(snapshot, state)) await dispatch();
		});
	}

	private async awaitPlacement(snapshot: Snapshot): Promise<void> {
		if (!withinPlacementWindow(snapshot)) {
			await this.snapshotRepository.failCreation(
				snapshot.id,
				SnapshotState.ERROR,
				PLACEMENT_TIMEOUT_REASON
			);
			return;
		}
		await this.snapshotRepository.update(snapshot.id, { updateData: {} });
	}

	private async initialMachine(snapshot: Snapshot): Promise<Machine | null> {
		const initialMachineId = snapshot.initialMachineId;
		if (initialMachineId) {
			const retired = await this.entityManager.transactional((manager) =>
				machineRetired(manager, initialMachineId)
			);
			const current = retired
				? null
				: await this.machineService.findOneOrFail(initialMachineId);
			if (
				current &&
				hypervisorAvailable(current) &&
				(await findCurrentMachineAssessment(
					this.entityManager.fork(),
					current.id
				))
			) {
				return current;
			}
			await this.snapshotRepository.update(snapshot.id, {
				updateData: { initialMachineId: null },
			});
		}
		const machine = await this.machineScheduling
			.findBestAvailableMachine({
				customerOrganizationId: snapshot.organizationId ?? null,
				placement: trustedPlatformPlacement(),
				cpuClass: CpuClass.DEDICATED,
				gpu: snapshot.gpu,
				gpuType: snapshot.gpuType ?? null,
				...(snapshot.buildInfo && SNAPSHOT_BUILDER_SHAPE),
			})
			.catch((error: unknown) => {
				this.logger.warn(
					`Failed to get initial machine: ${errorMessage(error)}`
				);
				return null;
			});
		if (machine) {
			await this.snapshotRepository.update(snapshot.id, {
				updateData: { initialMachineId: machine.id },
			});
		}
		return machine;
	}

	private async leavePending(
		snapshot: Snapshot,
		state: SnapshotState
	): Promise<boolean> {
		const updated = await this.snapshotRepository.update(snapshot.id, {
			updateData: { state },
			from: [SnapshotState.PENDING],
		});
		return updated !== null;
	}

	@OnAsyncEvent({ event: SnapshotEvents.CREATED })
	@IsolatedEntityManagerContext()
	private async handleSnapshotCreatedEvent(
		event: SnapshotCreatedEvent
	): Promise<void> {
		await this.syncSnapshotState(event.snapshot.id);
	}

	@OnAsyncEvent({ event: SnapshotEvents.ACTIVATED })
	@IsolatedEntityManagerContext()
	private async handleSnapshotActivatedEvent(
		event: SnapshotActivatedEvent
	): Promise<void> {
		await this.syncSnapshotState(event.snapshot.id);
	}
}
