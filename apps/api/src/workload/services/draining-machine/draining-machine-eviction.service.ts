/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { FilterQuery } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { InjectRedis } from '@nestjs-modules/ioredis';
import { DEFAULT_WORKLOAD_STOP_GRACE_SECONDS } from '@snapflow/schemas/workload/constants/workload.constants';
import Redis from 'ioredis';
import { settleSequentially } from '../../../common/utils/concurrency/sequential-async.util';
import { CommittedEventPublisher } from '../../../infra/database/services/committed-event-publisher.service';
import { RedisLockProvider } from '../../../infra/redis/providers/redis-lock.provider';
import type { Machine } from '../../../machine/entities/machine.entity';
import { MachineState } from '../../../machine/enums/machine-state.enum';
import { PlacementKind } from '../../../marketplace/enums/placement-kind.enum';
import {
	enqueueSandboxMachineWithdrawnNotice,
	enqueueServiceMachineWithdrawnNotice,
} from '../../../notification/utils/workload-notice-outbox.util';
import { NoAvailableMachineError } from '../../../placement/exceptions/no-available-machine.exception';
import { isPlacementRefusal } from '../../../placement/utils/placement-refusal.util';
import { workloadSchedulingParameters } from '../../../placement/utils/workload-scheduling.util';
import { BackupState } from '../../../volume/enums/backup-state.enum';
import {
	DRAINING_CURSOR,
	DRAINING_FORCE_STOP_MARGIN_SECONDS,
	DRAINING_MIGRATION_LOCK_TTL_SECONDS,
	DRAINING_WORKLOAD_LOCK_TTL_SECONDS,
	drainingCursorKey,
} from '../../constants/draining-machine.constants';
import { WORKLOAD_WORKER_LIMITS } from '../../constants/workload.constants';
import { FORCED_STOP } from '../../constants/workload-stop.constants';
import { Workload } from '../../entities/workload.entity';
import { WorkloadDesiredState } from '../../enums/workload-desired-state.enum';
import { WorkloadLifecycle } from '../../enums/workload-lifecycle.enum';
import { WorkloadOwnerKind } from '../../enums/workload-owner-kind.enum';
import { WorkloadState } from '../../enums/workload-state.enum';
import { OVERDUE_DRAINING_STOP_CANDIDATES_SQL } from '../../queries/draining-machine.query';
import {
	automaticServiceWorkloadIds,
	retirableServiceWorkloads,
} from '../../queries/leaving-machine-services.query';
import { backupHoldsStoppedDisk } from '../../queries/stopped-disk.query';
import { WorkloadRepository } from '../../repositories/workload.repository';
import { hydrateWorkloads } from '../../utils/hydrate-workloads.util';
import {
	KEYSET_ORDER,
	pageAfterCursor,
	workloadsAfterCursor,
} from '../../utils/keyset-batch.util';
import {
	type LeavingTerms,
	stopCauseFor,
} from '../../utils/leaving-terms.util';
import { getStateChangeLockKey } from '../../utils/lock-key.util';
import { STOPPED_RUNTIME_INTENT } from '../../utils/runtime/workload-runtime-intent.util';
import {
	BULK_STOPPABLE_WORKLOADS,
	bulkStopGuard,
	deletePolicy,
	type LifecyclePolicyChange,
	stopPolicy,
} from '../../utils/state/workload-stop-policy.util';
import { MachineReservationService } from '../reservation/machine-reservation.service';
import { WorkloadRuntimeSpecService } from '../runtime/workload-runtime-spec.service';

function evictPolicy(
	workload: Workload,
	machine: Machine,
	terms: LeavingTerms
): LifecyclePolicyChange {
	const policy = stopPolicy(stopCauseFor(terms, workload));
	if (workload.ownerKind !== WorkloadOwnerKind.SANDBOX) return policy;
	return {
		...policy,
		persistRelated: (manager) =>
			enqueueSandboxMachineWithdrawnNotice(manager, workload, machine),
	};
}

function retirePolicy(
	workload: Workload,
	machineId: string
): LifecyclePolicyChange {
	const policy = deletePolicy(workload);
	const { ownerKind, ownerId, organizationId } = workload;
	if (ownerKind !== WorkloadOwnerKind.SERVICE) return policy;
	return {
		...policy,
		persistRelated: async (manager) => {
			await policy.persistRelated?.(manager);
			await enqueueServiceMachineWithdrawnNotice(manager, {
				organizationId,
				serviceId: ownerId,
				machineId,
			});
		},
	};
}

@Injectable()
export class DrainingMachineEvictionService {
	private readonly logger = new Logger(DrainingMachineEvictionService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly workloadRepository: WorkloadRepository,
		private readonly machineReservations: MachineReservationService,
		private readonly redisLockProvider: RedisLockProvider,
		private readonly runtimeSpecs: WorkloadRuntimeSpecService,
		private readonly committedEvents: CommittedEventPublisher,
		@InjectRedis() private readonly redis: Redis
	) {}

	async migrateStoppedWorkloads(machine: Machine): Promise<void> {
		const limit = WORKLOAD_WORKER_LIMITS.drainingSandboxBatchSize;
		const where: FilterQuery<Workload> = {
			ownerKind: WorkloadOwnerKind.SANDBOX,
			machineId: machine.id,
			placementKind: PlacementKind.FLEXIBLE,
			state: WorkloadState.STOPPED,
			desiredState: WorkloadDesiredState.STOPPED,
			pending: false,
			backupState: BackupState.COMPLETED,
			backupSnapshot: { $ne: null },
		};
		const sandboxes = await pageAfterCursor(
			this.redis,
			drainingCursorKey(DRAINING_CURSOR.MIGRATE, machine.id),
			limit,
			(after) =>
				this.entityManager.find(Workload, workloadsAfterCursor(where, after), {
					orderBy: KEYSET_ORDER,
					limit,
				})
		);

		await settleSequentially(sandboxes, (workload) =>
			this.redisLockProvider.runExclusive(
				getStateChangeLockKey(workload.id),
				DRAINING_MIGRATION_LOCK_TTL_SECONDS,
				async () => {
					try {
						await this.migrateWorkload(workload, machine);
					} catch (error) {
						this.logger.error(
							`Error migrating workload ${workload.id} from draining machine ${machine.id}`,
							error
						);
					}
				}
			)
		);
	}

	private async migrateWorkload(
		workload: Workload,
		{ id: drainingMachineId, state }: Machine
	): Promise<void> {
		if (
			state === MachineState.READY &&
			!(await backupHoldsStoppedDisk(this.entityManager, workload))
		) {
			return;
		}
		const backupSnapshot = workload.backupSnapshot;
		if (!backupSnapshot) {
			throw new Error(
				`Workload ${workload.id} has no completed backup artifact`
			);
		}
		const parameters = {
			...workloadSchedulingParameters(workload),
			snapshotRef: backupSnapshot,
			excludedMachineIds: [drainingMachineId],
		};
		let migrating: Workload;
		try {
			migrating = await this.workloadRepository.update(workload.id, {
				entity: workload,
				updateData: {
					state: WorkloadState.RESTORING,
					prevMachineId: drainingMachineId,
				},
				reserveMachine: (manager, coLockedMachineIds) =>
					this.machineReservations.reserveAvailable(
						manager,
						parameters,
						coLockedMachineIds
					),
				runtimeIntent: (machineId) =>
					this.runtimeSpecs.backupIntent(
						workload,
						machineId,
						WorkloadLifecycle.STOPPED
					),
			});
		} catch (error) {
			if (
				error instanceof NoAvailableMachineError ||
				isPlacementRefusal(error)
			) {
				this.logger.debug(
					`Backup ${backupSnapshot} of workload ${workload.id} cannot move yet (${error.message}); migration deferred`
				);
				return;
			}
			throw error;
		}

		this.logger.log(
			`Migrating workload ${workload.id} from draining machine ${drainingMachineId} to machine ${migrating.machineId}`
		);
	}

	async stopRunningWorkloads(
		machine: Machine,
		terms: LeavingTerms
	): Promise<void> {
		const relocating = terms.automaticStay
			? await automaticServiceWorkloadIds(this.entityManager, machine.id, terms)
			: [];
		const workloads = await this.entityManager.find(
			Workload,
			{
				id: { $nin: relocating },
				machineId: machine.id,
				$or: [...BULK_STOPPABLE_WORKLOADS],
			},
			{ limit: WORKLOAD_WORKER_LIMITS.drainingSandboxBatchSize }
		);
		await this.applyToAll(workloads, machine.id, (workload) =>
			evictPolicy(workload, machine, terms)
		);
	}

	async retireStoppedServices(
		machine: Machine,
		terms: LeavingTerms
	): Promise<void> {
		const rows = await retirableServiceWorkloads(this.entityManager, {
			machineId: machine.id,
			includeAutomatic: terms.retireAutomatic,
			recoverableOnly: terms.recoverableOnly,
			limit: WORKLOAD_WORKER_LIMITS.drainingSandboxBatchSize,
		});
		await this.applyToAll(
			await hydrateWorkloads(this.entityManager, rows),
			machine.id,
			(workload) => retirePolicy(workload, machine.id)
		);
	}

	private async applyToAll(
		workloads: readonly Workload[],
		machineId: string,
		policyFor: (workload: Workload) => LifecyclePolicyChange
	): Promise<void> {
		await settleSequentially(workloads, async (workload) => {
			const policy = policyFor(workload);
			try {
				await this.redisLockProvider.runExclusive(
					getStateChangeLockKey(workload.id),
					DRAINING_WORKLOAD_LOCK_TTL_SECONDS,
					() => this.applyPolicy(workload, policy)
				);
			} catch (error) {
				this.logger.error(
					`Failed to request ${policy.updateData.desiredState} for workload ${workload.id} on draining machine ${machineId}`,
					error
				);
			}
		});
	}

	async forceStopOverdueWorkloads(machineId: string): Promise<void> {
		const rows = await this.entityManager.execute<{ id: string }[]>(
			OVERDUE_DRAINING_STOP_CANDIDATES_SQL,
			[
				machineId,
				WorkloadState.STOPPING,
				WorkloadDesiredState.STOPPED,
				DEFAULT_WORKLOAD_STOP_GRACE_SECONDS,
				DRAINING_FORCE_STOP_MARGIN_SECONDS,
				WORKLOAD_WORKER_LIMITS.drainingSandboxBatchSize,
			]
		);

		await settleSequentially(rows, async ({ id }) => {
			try {
				await this.redisLockProvider.runExclusive(
					getStateChangeLockKey(id),
					DRAINING_WORKLOAD_LOCK_TTL_SECONDS,
					() => this.forceStop(id, machineId)
				);
			} catch (error) {
				this.logger.error(
					`Failed to force stop workload ${id} on draining machine ${machineId} after its stop grace`,
					error
				);
			}
		});
	}

	private async forceStop(
		workloadId: string,
		machineId: string
	): Promise<void> {
		this.logger.warn(
			`Workload ${workloadId} on draining machine ${machineId} did not stop within its grace; force stopping it`
		);
		const requested = await this.entityManager.findOne(
			Workload,
			{ id: workloadId },
			{ fields: ['stopRequest'], disableIdentityMap: true }
		);
		await this.workloadRepository.updateWhere(workloadId, {
			updateData: {
				stopRequest: { ...requested?.stopRequest, ...FORCED_STOP },
			},
			whereCondition: {
				machineId,
				state: WorkloadState.STOPPING,
				desiredState: WorkloadDesiredState.STOPPED,
			},
			runtimeIntent: STOPPED_RUNTIME_INTENT,
		});
	}

	private async applyPolicy(
		workload: Workload,
		policy: LifecyclePolicyChange
	): Promise<void> {
		const updated = await this.workloadRepository.updateWhere(workload.id, {
			updateData: policy.updateData,
			whereCondition: bulkStopGuard(workload),
			assertLocked: policy.persistRelated,
			runtimeIntent: policy.runtimeIntent,
		});
		policy.publish?.(this.committedEvents, updated);
	}

	async archiveStoppedWorkloads(machineId: string): Promise<void> {
		const sandboxes = await this.entityManager.find(
			Workload,
			{
				ownerKind: WorkloadOwnerKind.SANDBOX,
				machineId,
				state: WorkloadState.STOPPED,
				desiredState: WorkloadDesiredState.STOPPED,
				backupState: BackupState.COMPLETED,
				backupSnapshot: { $ne: null },
				pending: false,
			},
			{ limit: WORKLOAD_WORKER_LIMITS.drainingSandboxBatchSize }
		);

		await settleSequentially(sandboxes, (workload) =>
			this.redisLockProvider.runExclusive(
				getStateChangeLockKey(workload.id),
				DRAINING_WORKLOAD_LOCK_TTL_SECONDS,
				async () => {
					try {
						await this.workloadRepository.updateWhere(workload.id, {
							updateData: { desiredState: WorkloadDesiredState.ARCHIVED },
							whereCondition: { pending: false, state: WorkloadState.STOPPED },
						});
					} catch (error) {
						this.logger.error(
							`Failed to request archive for workload ${workload.id} on draining machine ${machineId}`,
							error
						);
					}
				}
			)
		);
	}

	async archiveErroredWorkloads(machineId: string): Promise<void> {
		const sandboxes = await this.entityManager.find(
			Workload,
			{
				ownerKind: WorkloadOwnerKind.SANDBOX,
				machineId,
				state: WorkloadState.ERROR,
				recoverable: false,
				desiredState: {
					$nin: [WorkloadDesiredState.DESTROYED, WorkloadDesiredState.ARCHIVED],
				},
				backupState: BackupState.COMPLETED,
				backupSnapshot: { $ne: null },
			},
			{ limit: WORKLOAD_WORKER_LIMITS.drainingSandboxBatchSize }
		);

		await settleSequentially(sandboxes, (workload) =>
			this.redisLockProvider.runExclusive(
				getStateChangeLockKey(workload.id),
				DRAINING_WORKLOAD_LOCK_TTL_SECONDS,
				async () => {
					try {
						this.logger.warn(
							`Setting desired state to ARCHIVED for errored workload ${workload.id} on draining machine ${machineId} (previous desired state: ${workload.desiredState})`
						);
						await this.workloadRepository.updateWhere(workload.id, {
							updateData: { desiredState: WorkloadDesiredState.ARCHIVED },
							whereCondition: { state: WorkloadState.ERROR },
						});
					} catch (error) {
						this.logger.error(
							`Failed to set desired state to ARCHIVED for errored workload ${workload.id} on draining machine ${machineId}`,
							error
						);
					}
				}
			)
		);
	}
}
