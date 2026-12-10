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
import {
	MILLISECONDS_PER_HOUR,
	MILLISECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';
import { IsolatedEntityManagerContext } from '../../common/decorators/isolated-entity-manager-context.decorator';
import { OnAsyncEvent } from '../../common/decorators/on-async-event.decorator';
import { settleSequentially } from '../../common/utils/concurrency/sequential-async.util';
import { isRetryableWorkerError } from '../../common/utils/error/classify-exception.util';
import { errorMessage } from '../../common/utils/error/error.util';
import { sanitizeWorkerError } from '../../common/utils/error/sanitize-worker-error.util';
import { millisecondsBetween } from '../../common/utils/time.util';
import { RedisLockProvider } from '../../infra/redis/providers/redis-lock.provider';
import { Machine } from '../../machine/entities/machine.entity';
import { MachineService } from '../../machine/services/machine.service';
import { MachineSchedulingService } from '../../placement/services/machine-scheduling.service';
import { trustedPlatformPlacement } from '../../placement/utils/sandbox-placement.util';
import { SANDBOX_WORKER_LIMITS } from '../../sandbox/constants/sandbox.constants';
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

const SNAPSHOT_STATE_LOCK_TTL_SECONDS = 60;
const SNAPSHOT_STATE_WORKER_LOCK = 'check-snapshot-state-worker-lock';
const SNAPSHOT_STATE_WORKER_LOCK_TTL_SECONDS = 10 * 60;
const PUBLICATION_TIMEOUT_MS = 60 * MILLISECONDS_PER_MINUTE;
const PUBLICATION_TIMEOUT_REASON =
	'Timeout publishing snapshot on its initial machine';
const PLACEMENT_TIMEOUT_HOURS = 6;
const PLACEMENT_TIMEOUT_MS = PLACEMENT_TIMEOUT_HOURS * MILLISECONDS_PER_HOUR;
const PLACEMENT_TIMEOUT_REASON =
	'No machine became available to create the snapshot';
const SNAPSHOT_BUILDER_SHAPE = { cpu: 2, memoryGiB: 4, diskGiB: 20 } as const;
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
		await this.redisLockProvider.runExclusive(
			SNAPSHOT_STATE_WORKER_LOCK,
			SNAPSHOT_STATE_WORKER_LOCK_TTL_SECONDS,
			async () => {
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
		);
	}

	private creatingSnapshots(
		states: readonly SnapshotState[]
	): Promise<Snapshot[]> {
		return this.entityManager.find(
			Snapshot,
			{ state: { $in: [...states] } },
			{
				orderBy: { updatedAt: 'ASC', id: 'ASC' },
				limit: SANDBOX_WORKER_LIMITS.snapshotBatchSize,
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
					if (pending && this.retriesPending(snapshot, error)) {
						this.logger.warn(
							`Transient error starting snapshot ${snapshot.id}, retrying on the next sweep: ${errorMessage(error)}`
						);
						return;
					}
					this.logger.error(
						`Snapshot ${snapshot.id} failed: ${errorMessage(error)}`
					);
					await this.fail(
						snapshot,
						pending && snapshot.buildInfo
							? SnapshotState.BUILD_FAILED
							: SnapshotState.ERROR,
						sanitizeWorkerError(error, SNAPSHOT_INTERNAL_ERROR_REASON)
					);
				}
			}
		);
	}

	private retriesPending(snapshot: Snapshot, error: unknown): boolean {
		return (
			isRetryableWorkerError(error) &&
			millisecondsBetween(snapshot.createdAt, new Date()) <=
				PLACEMENT_TIMEOUT_MS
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
			await this.fail(
				snapshot,
				SnapshotState.ERROR,
				PUBLICATION_TIMEOUT_REASON
			);
			return;
		}
		await this.activation.activateIfHeld(snapshot);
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
		if (
			millisecondsBetween(snapshot.createdAt, new Date()) > PLACEMENT_TIMEOUT_MS
		) {
			await this.fail(snapshot, SnapshotState.ERROR, PLACEMENT_TIMEOUT_REASON);
			return;
		}
		await this.snapshotRepository.update(snapshot.id, { updateData: {} });
	}

	private async initialMachine(snapshot: Snapshot): Promise<Machine | null> {
		if (snapshot.initialMachineId) {
			return this.machineService.findOneOrFail(snapshot.initialMachineId);
		}
		const machine = await this.machineScheduling
			.findBestAvailableMachine({
				customerOrganizationId: snapshot.organizationId ?? null,
				placement: trustedPlatformPlacement(),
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

	private async fail(
		snapshot: Snapshot,
		state: SnapshotState,
		errorReason: string
	): Promise<void> {
		await this.snapshotRepository.update(snapshot.id, {
			updateData: { state, errorReason },
			from: SNAPSHOT_CREATING_STATES,
		});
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
