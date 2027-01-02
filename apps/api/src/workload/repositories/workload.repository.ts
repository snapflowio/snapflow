/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type FilterQuery, TransactionPropagation } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { CommittedEventPublisher } from '../../infra/database/services/committed-event-publisher.service';
import {
	lockRowIdsForNoKeyUpdate,
	lockRowsForNoKeyUpdate,
} from '../../infra/database/utils/row-lock.util';
import { observeOperation } from '../../infra/logging/utils/operation-observability.util';
import { MachineDesiredStateRevisionService } from '../../machine/services/desired-state/machine-desired-state-revision.service';
import { desiredStateMachineIds } from '../../machine/utils/desired-state/desired-state-change.util';
import { placedMachineRuntime } from '../../machine/utils/machine-tenancy.util';
import type { PriceEndReason } from '../../marketplace/enums/price-end-reason.enum';
import {
	type SynchronizePlacementOptions,
	WorkloadPlacementService,
} from '../../placement/services/workload-placement.service';
import { VolumeAttachmentService } from '../../volume/services/volume-attachment.service';
import { WorkloadPersistenceEvents } from '../constants/workload-persistence-events.constants';
import { ATTACHMENT_RELEASING_STATES } from '../constants/workload-state-machine.constants';
import { Workload } from '../entities/workload.entity';
import { WorkloadLastActivity } from '../entities/workload-last-activity.entity';
import type { PlacementLocality } from '../enums/placement-locality.enum';
import { WorkloadPersistedEvent } from '../events/workload-persisted.event';
import { WorkloadPersistedUpdateEvent } from '../events/workload-persisted-update.event';
import { WorkloadAbuseHoldException } from '../exceptions/workload-abuse-hold.exception';
import { WorkloadConflictException } from '../exceptions/workload-conflict.exception';
import { WorkloadNotFoundException } from '../exceptions/workload-not-found.exception';
import {
	intentChanges,
	type RuntimeIntentSource,
	resolveRuntimeIntent,
} from '../queries/runtime-intent.query';
import type { ReservedMachine } from '../services/reservation/machine-reservation.service';
import {
	failedRuntimeIntent,
	type WorkloadRuntimeIntent,
} from '../utils/runtime/workload-runtime-intent.util';
import {
	assertAbuseHoldAllowsStart,
	startsRuntime,
} from '../utils/state/abuse-hold.util';
import { assertDeletionStaysFinal } from '../utils/state/final-deletion.util';
import { getWorkloadInvariantChanges } from '../utils/state/workload-invariants.util';
import { assertWorkloadDesiredStateAcceptsState } from '../utils/state/workload-state-validation.util';
import {
	persistedConcurrencyGuard,
	placementSynchronizationOptions,
	type WorkloadSnapshot,
	workloadUpdateEvents,
} from '../utils/workload-update.util';

export type MachineReservation = (
	manager: EntityManager,
	coLockedMachineIds: readonly string[]
) => Promise<ReservedMachine>;

export interface ReservedInsert {
	reserveMachine: (manager: EntityManager) => Promise<ReservedMachine>;
	persistRelated?: (manager: EntityManager) => Promise<void>;
	manager?: EntityManager;
	runtimeIntent?: (machineId: string) => Promise<WorkloadRuntimeIntent>;
}

interface InsertOptions {
	persistRelated?: (manager: EntityManager) => Promise<void>;
	locality?: PlacementLocality;
	runtimeIntent?: (machineId: string) => Promise<WorkloadRuntimeIntent>;
}

function updateStamp(
	previous: Pick<Workload, 'state'>,
	next: Pick<Workload, 'state'>
): Partial<Pick<Workload, 'updatedAt' | 'stateChangedAt'>> {
	const now = new Date();
	return next.state === previous.state
		? { updatedAt: now }
		: { updatedAt: now, stateChangedAt: now };
}

@Injectable()
export class WorkloadRepository {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly eventEmitter: EventEmitter2,
		private readonly workloadPlacementService: WorkloadPlacementService,
		private readonly desiredStateRevisions: MachineDesiredStateRevisionService,
		private readonly committedEvents: CommittedEventPublisher,
		private readonly volumeAttachments: VolumeAttachmentService
	) {}

	async insert(
		workload: Workload,
		persistRelated?: (manager: EntityManager) => Promise<void>,
		manager?: EntityManager
	): Promise<Workload> {
		this.prepareForInsert(workload);
		const options = { persistRelated };
		if (manager) {
			await this.persistInsert(manager, workload, options);
		} else {
			await this.entityManager.transactional(
				(entityManager) => this.persistInsert(entityManager, workload, options),
				{ propagation: TransactionPropagation.REQUIRED }
			);
		}
		return workload;
	}

	async insertWithMachineReservation(
		workload: Workload,
		{ reserveMachine, persistRelated, manager, runtimeIntent }: ReservedInsert
	): Promise<Workload> {
		this.prepareForInsert(workload);
		const persist = async (entityManager: EntityManager) => {
			const { machine, locality } = await reserveMachine(entityManager);
			workload.machineId = machine.id;
			workload.locateOn(machine, placedMachineRuntime(machine));
			workload.enforceInvariants();
			await this.persistInsert(entityManager, workload, {
				persistRelated,
				locality,
				runtimeIntent,
			});
		};
		if (manager) await persist(manager);
		else {
			await this.entityManager.transactional(persist, {
				propagation: TransactionPropagation.REQUIRED,
			});
		}
		return workload;
	}

	private prepareForInsert(workload: Workload): void {
		const now = new Date();
		if (!workload.createdAt) {
			workload.createdAt = now;
		}
		if (!workload.updatedAt) {
			workload.updatedAt = now;
		}
		if (!workload.stateChangedAt) {
			workload.stateChangedAt = workload.createdAt;
		}

		workload.assertValid();
		workload.enforceInvariants();
	}

	private async persistInsert(
		entityManager: EntityManager,
		workload: Workload,
		{ persistRelated, locality, runtimeIntent }: InsertOptions
	): Promise<void> {
		await observeOperation(
			'workload.persistence.insert',
			{
				'workload.mode': workload.mode,
			},
			async () => {
				entityManager.persist(workload);
				await entityManager.flush();
				if (runtimeIntent) {
					await this.applyInsertedRuntimeIntent(
						entityManager,
						workload,
						runtimeIntent
					);
				}
				const revisedMachineIds = desiredStateMachineIds(null, workload);
				await this.workloadPlacementService.synchronizeAssignment(
					entityManager,
					workload,
					{ revisedMachineIds, locality }
				);
				await this.desiredStateRevisions.advance(
					entityManager,
					revisedMachineIds
				);
				const lastActivity = await this.upsertLastActivity(
					entityManager,
					workload.id,
					workload.createdAt
				);
				workload.lastActivityAt = lastActivity;
				if (persistRelated) await persistRelated(entityManager);
				await this.eventEmitter.emitAsync(
					WorkloadPersistenceEvents.CREATED,
					new WorkloadPersistedEvent(entityManager, workload)
				);
			}
		);
	}

	private async applyInsertedRuntimeIntent(
		entityManager: EntityManager,
		workload: Workload,
		source: (machineId: string) => Promise<WorkloadRuntimeIntent>
	): Promise<void> {
		Object.assign(
			workload,
			await intentChanges(
				entityManager,
				workload,
				await resolveRuntimeIntent(workload, source)
			)
		);
		workload.enforceInvariants();
		await entityManager.flush();
	}

	async update(
		id: string,
		params: {
			updateData: Partial<Workload>;
			entity?: Workload;
			reserveMachine?: MachineReservation;
			runtimeIntent?: RuntimeIntentSource;
			priceEndReason?: PriceEndReason;
		}
	): Promise<Workload> {
		const {
			updateData,
			entity,
			reserveMachine,
			runtimeIntent,
			priceEndReason,
		} = params;

		const workload =
			entity ?? (await this.entityManager.findOne(Workload, { id }));
		if (!workload) {
			throw new WorkloadNotFoundException(id);
		}

		const persistedGuard = persistedConcurrencyGuard(
			workload,
			this.entityManager.getUnitOfWork().getOriginalEntityData(workload)
		);
		const previousWorkload = { ...workload, ...persistedGuard };
		const inMemory = { ...workload };
		try {
			await this.entityManager.transactional(
				async (entityManager) => {
					const changes: Partial<Workload> = { ...updateData };
					let locality: PlacementLocality | undefined;
					let restoreFromBackup: string | undefined;
					let reservedMachine: ReservedMachine['machine'] | undefined;
					if (reserveMachine) {
						await lockRowIdsForNoKeyUpdate(entityManager, Workload, [
							workload.id,
						]);
						await this.workloadPlacementService.lockPlacement(
							entityManager,
							workload.id
						);
						// biome-ignore lint/nursery/useAwaitThenable: Biome does not infer return types through function type aliases; MachineReservation returns a Promise
						const reserved = await reserveMachine(
							entityManager,
							previousWorkload.machineId ? [previousWorkload.machineId] : []
						);
						changes.machineId = reserved.machine.id;
						reservedMachine = reserved.machine;
						if (reserved.wholeMachineShape) {
							changes.cpu = reserved.wholeMachineShape.cpu;
							changes.mem = reserved.wholeMachineShape.memoryGiB;
							changes.gpu = reserved.wholeMachineShape.gpu;
						}
						locality = reserved.locality;
					}
					const requested = {
						...previousWorkload,
						...changes,
					};
					const intent = runtimeIntent
						? await resolveRuntimeIntent(requested, runtimeIntent)
						: failedRuntimeIntent(previousWorkload, requested);
					if (intent) {
						Object.assign(
							changes,
							await intentChanges(entityManager, requested, intent)
						);
						restoreFromBackup = intent.restoreFromBackup;
					}
					assertDeletionStaysFinal(previousWorkload, changes);
					const nextWorkload = { ...previousWorkload, ...changes };
					assertWorkloadDesiredStateAcceptsState(nextWorkload);
					assertAbuseHoldAllowsStart(previousWorkload, nextWorkload);
					Object.assign(
						changes,
						getWorkloadInvariantChanges(nextWorkload),
						updateStamp(previousWorkload, nextWorkload)
					);
					await this.persistGuardedUpdate(
						entityManager,
						workload.id,
						persistedGuard,
						changes,
						startsRuntime(previousWorkload, nextWorkload)
					);
					Object.assign(workload, persistedGuard, changes);
					if (reservedMachine) {
						workload.locateOn(
							reservedMachine,
							placedMachineRuntime(reservedMachine)
						);
					}
					await this.synchronizeUpdatedWorkload(
						entityManager,
						workload,
						previousWorkload,
						{ locality, priceEndReason, restoreFromBackup }
					);
				},
				{ propagation: TransactionPropagation.REQUIRED }
			);
		} catch (error) {
			Object.assign(workload, inMemory);
			throw error;
		}
		this.entityManager.getUnitOfWork().merge(workload);

		this.emitUpdateEvents(workload, previousWorkload);
		return workload;
	}

	async updateWhere(
		id: string,
		params: {
			updateData: Partial<Workload>;
			whereCondition: FilterQuery<Workload>;
			runtimeIntent?: WorkloadRuntimeIntent;
			assertLocked?: (manager: EntityManager) => Promise<void>;
			replacePlacement?: boolean;
		}
	): Promise<Workload> {
		const {
			updateData,
			whereCondition,
			runtimeIntent,
			assertLocked,
			replacePlacement,
		} = params;

		const result = await this.entityManager.transactional(
			async (entityManager) => {
				const [workload] = await lockRowsForNoKeyUpdate(
					entityManager,
					Workload,
					[id],
					whereCondition
				);
				if (!workload) {
					throw new WorkloadConflictException();
				}
				assertDeletionStaysFinal(workload, updateData);
				if (assertLocked) await assertLocked(entityManager);

				const previousWorkload = { ...workload };
				Object.assign(workload, updateData);
				const intent =
					runtimeIntent ?? failedRuntimeIntent(previousWorkload, workload);
				if (intent) {
					Object.assign(
						workload,
						await intentChanges(entityManager, workload, intent)
					);
				}
				workload.assertValid();
				assertAbuseHoldAllowsStart(previousWorkload, workload);
				workload.enforceInvariants();
				Object.assign(workload, updateStamp(previousWorkload, workload));
				await this.synchronizeUpdatedWorkload(
					entityManager,
					workload,
					previousWorkload,
					replacePlacement ? { replacePlacement } : {}
				);
				await entityManager.flush();
				return { workload, previousWorkload };
			},
			{ propagation: TransactionPropagation.REQUIRED }
		);
		this.emitUpdateEvents(result.workload, result.previousWorkload);
		return result.workload;
	}

	private async persistGuardedUpdate(
		entityManager: EntityManager,
		id: string,
		persistedGuard: ReturnType<typeof persistedConcurrencyGuard>,
		changes: Partial<Workload>,
		starting: boolean
	): Promise<void> {
		const affected = await entityManager.nativeUpdate(
			Workload,
			{ id, ...persistedGuard, ...(starting && { abuseHold: false }) },
			changes
		);
		if (affected > 0) return;
		if (
			starting &&
			(await entityManager.count(Workload, { id, abuseHold: true })) > 0
		) {
			throw new WorkloadAbuseHoldException();
		}
		throw new WorkloadConflictException();
	}

	private async synchronizeUpdatedWorkload(
		entityManager: EntityManager,
		workload: Workload,
		previousWorkload: WorkloadSnapshot,
		placement: Pick<
			SynchronizePlacementOptions,
			'locality' | 'priceEndReason' | 'restoreFromBackup' | 'replacePlacement'
		> = {}
	): Promise<void> {
		const revisedMachineIds = desiredStateMachineIds(
			previousWorkload,
			workload
		);
		await this.workloadPlacementService.synchronizeAssignment(
			entityManager,
			workload,
			{
				...placementSynchronizationOptions(previousWorkload, workload),
				revisedMachineIds,
				...placement,
			}
		);
		await this.desiredStateRevisions.advance(entityManager, revisedMachineIds);
		if (
			previousWorkload.state !== workload.state ||
			previousWorkload.desiredState !== workload.desiredState
		) {
			await this.eventEmitter.emitAsync(
				WorkloadPersistenceEvents.UPDATED,
				new WorkloadPersistedUpdateEvent(
					entityManager,
					workload,
					previousWorkload
				)
			);
		}
		if (previousWorkload.state === workload.state) return;
		workload.lastActivityAt = await this.upsertLastActivity(
			entityManager,
			workload.id,
			workload.updatedAt
		);
		if (ATTACHMENT_RELEASING_STATES.has(workload.state)) {
			await this.volumeAttachments.releaseAttachments(
				entityManager,
				workload.id
			);
		}
	}

	private async upsertLastActivity(
		entityManager: EntityManager,
		workloadId: string,
		lastActivityAt: Date
	): Promise<WorkloadLastActivity> {
		return entityManager.upsert(
			WorkloadLastActivity,
			{ workload: workloadId, lastActivityAt },
			{ onConflictFields: ['workload'] }
		);
	}

	private emitUpdateEvents(
		updatedWorkload: Workload,
		previousWorkload: Parameters<typeof workloadUpdateEvents>[1]
	): void {
		for (const [name, payload] of workloadUpdateEvents(
			updatedWorkload,
			previousWorkload
		)) {
			this.committedEvents.publish(name, payload);
		}
	}
}
