/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { RequestContext } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { InjectRedis } from '@nestjs-modules/ioredis';
import { Redis } from 'ioredis';
import { errorMessage } from '../../../common/utils/error/error.util';
import { addMilliseconds } from '../../../common/utils/time.util';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { UNOBSERVED_CREATE_REASSIGNMENT } from '../../../machine/constants/machine-desired-state.constants';
import { MACHINE_RELIABILITY_EVENT_KIND } from '../../../machine/constants/machine-reliability.constants';
import { Machine } from '../../../machine/entities/machine.entity';
import { MachineState } from '../../../machine/enums/machine-state.enum';
import { MachinePlatformObservationService } from '../../../machine/services/machine-platform-observation.service';
import type { CustomerMachineParams } from '../../../machine/types/machine-scheduling.types';
import { lockMachinesForUpdate } from '../../../machine/utils/machine-lock.util';
import { NoAvailableMachineError } from '../../../placement/exceptions/no-available-machine.exception';
import { MachineSchedulingService } from '../../../placement/services/machine-scheduling.service';
import { isPlacementRefusal } from '../../../placement/utils/placement-refusal.util';
import { workloadSchedulingParameters } from '../../../placement/utils/workload-scheduling.util';
import { Workload } from '../../entities/workload.entity';
import { WorkloadPlacement } from '../../entities/workload-placement.entity';
import { WorkloadDesiredState } from '../../enums/workload-desired-state.enum';
import { WorkloadState } from '../../enums/workload-state.enum';
import { UNOBSERVED_CREATE_CANDIDATES_SQL } from '../../queries/unobserved-create.query';
import { WorkloadRepository } from '../../repositories/workload.repository';
import { pageAfterCursor } from '../../utils/keyset-batch.util';
import { createRelocatable } from '../../utils/runtime/create-relocation.util';
import { MachineReservationService } from '../reservation/machine-reservation.service';
import { WorkloadRuntimeSpecService } from '../runtime/workload-runtime-spec.service';

const FIXED_MACHINE_CREATE_UNOBSERVED_REASON =
	'The assigned machine did not report that it created the workload';

const UNOBSERVED_CREATE_CURSOR_BUCKET = 'unobserved-create-reassignment';

function machineIsLive(machine: Machine | null, now: Date): boolean {
	return (
		machine?.state === MachineState.READY &&
		machine.sessionExpiresAt !== null &&
		machine.sessionExpiresAt > now
	);
}

@Injectable()
export class UnobservedCreateReassignmentService {
	private readonly logger = new Logger(
		UnobservedCreateReassignmentService.name
	);

	constructor(
		private readonly entityManager: EntityManager,
		@InjectRedis() private readonly redis: Redis,
		private readonly workloadRepository: WorkloadRepository,
		private readonly machines: MachineSchedulingService,
		private readonly reservations: MachineReservationService,
		private readonly platformObservations: MachinePlatformObservationService,
		private readonly runtimeSpecs: WorkloadRuntimeSpecService
	) {}

	async reassignDue(): Promise<void> {
		await RequestContext.create(this.entityManager, () =>
			this.reassignDueInContext()
		);
	}

	private async reassignDueInContext(): Promise<void> {
		const now = await databaseNow(this.entityManager);
		const { batchSize, graceMilliseconds } = UNOBSERVED_CREATE_REASSIGNMENT;
		const rows = await pageAfterCursor(
			this.redis,
			UNOBSERVED_CREATE_CURSOR_BUCKET,
			batchSize,
			(after) =>
				this.entityManager.execute<Pick<Workload, 'id'>[]>(
					UNOBSERVED_CREATE_CANDIDATES_SQL,
					[
						WorkloadState.CREATING,
						WorkloadDesiredState.STARTED,
						addMilliseconds(now, -graceMilliseconds),
						MachineState.READY,
						now,
						after,
						after,
						batchSize,
					]
				)
		);
		for (const { id } of rows) {
			try {
				await this.reassign(id);
			} catch (error) {
				this.logger.warn(
					`Could not reassign the create of workload ${id}: ${errorMessage(error)}`
				);
			}
		}
	}

	private async alternativeMachine(
		parameters: CustomerMachineParams
	): Promise<Machine | null> {
		try {
			return await this.machines.findBestMachine(parameters);
		} catch (error) {
			if (isPlacementRefusal(error)) return null;
			throw error;
		}
	}

	private async reassign(workloadId: string): Promise<void> {
		const workload = await this.entityManager.findOne(
			Workload,
			{ id: workloadId },
			{ populate: ['runtimeSpec'] }
		);
		const oldMachineId = workload?.machineId;
		if (!workload?.runtimeSpec || !oldMachineId) return;
		const { source, pod } = workload.runtimeSpec;
		const [container] = pod?.containers ?? [];
		if (!source.pod || !container) return;
		if (!createRelocatable(workload)) {
			await this.workloadRepository.update(workload.id, {
				entity: workload,
				updateData: {
					state: WorkloadState.ERROR,
					errorReason: FIXED_MACHINE_CREATE_UNOBSERVED_REASON,
					recoverable: false,
				},
			});
			return;
		}

		const parameters: CustomerMachineParams = {
			...workloadSchedulingParameters(workload),
			snapshotRef: container.image,
			excludedMachineIds: [oldMachineId],
		};
		const newMachine = await this.alternativeMachine(parameters);
		if (!newMachine) return;
		const abandoned = await this.entityManager.findOne(
			WorkloadPlacement,
			{ workloadId: workload.id, machineId: oldMachineId, releasedAt: null },
			{ fields: ['id'], disableIdentityMap: true }
		);

		try {
			await this.workloadRepository.update(workload.id, {
				entity: workload,
				updateData: { prevMachineId: null },
				runtimeIntent: (machineId) =>
					this.runtimeSpecs.imageIntent(workload, machineId),
				reserveMachine: async (manager) => {
					const machines = await lockMachinesForUpdate(manager, [
						oldMachineId,
						newMachine.id,
					]);
					const oldMachine =
						machines.find(({ id }) => id === oldMachineId) ?? null;
					if (machineIsLive(oldMachine, await databaseNow(manager))) {
						throw new NoAvailableMachineError();
					}
					const reserved = await this.reservations.reserveSpecific(
						manager,
						newMachine.id,
						parameters
					);
					if (!reserved) throw new NoAvailableMachineError();
					return reserved;
				},
			});
		} catch (error) {
			if (
				error instanceof NoAvailableMachineError ||
				isPlacementRefusal(error)
			) {
				return;
			}
			throw error;
		}
		if (abandoned) {
			await this.platformObservations.observePlacement(
				MACHINE_RELIABILITY_EVENT_KIND.CREATE_UNOBSERVED,
				abandoned.id
			);
		}
		this.logger.warn(
			`Reassigned the unobserved create of workload ${workload.id} from machine ${oldMachineId} to machine ${newMachine.id}`
		);
	}
}
