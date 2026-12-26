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
import { BuildInfo } from '../../../build/entities/build-info.entity';
import { withBuilderRoom } from '../../../build/utils/builder-room.util';
import { millisecondsBetween } from '../../../common/utils/time.util';
import { recordOperationDuration } from '../../../infra/logging/utils/operation-observability.util';
import { Machine } from '../../../machine/entities/machine.entity';
import { MachineSnapshotTargetReason } from '../../../machine/enums/machine-snapshot-target-reason.enum';
import { MachineSnapshotTargetService } from '../../../machine/services/desired-state/machine-snapshot-target.service';
import { MachineService } from '../../../machine/services/machine.service';
import type { CustomerMachineParams } from '../../../machine/types/machine-scheduling.types';
import { JobConflictException } from '../../../machine-job/exceptions/job-conflict.exception';
import { MachineJobDispatchService } from '../../../machine-job/services/machine-job-dispatch.service';
import { NoAvailableMachineError } from '../../../placement/exceptions/no-available-machine.exception';
import { MachineSchedulingService } from '../../../placement/services/machine-scheduling.service';
import { isPlacementRefusal } from '../../../placement/utils/placement-refusal.util';
import { workloadSchedulingParameters } from '../../../placement/utils/workload-scheduling.util';
import { RegistrySourceService } from '../../../registry/services/registry-source.service';
import { SnapshotBuildProgressService } from '../../../snapshot/services/creation/snapshot-build-progress.service';
import { Workload } from '../../entities/workload.entity';
import { WorkloadState } from '../../enums/workload-state.enum';
import { WorkloadRepository } from '../../repositories/workload.repository';
import { WorkloadStartWaitService } from '../../services/lifecycle/workload-start-wait.service';
import { MachineReservationService } from '../../services/reservation/machine-reservation.service';
import {
	DONT_SYNC_AGAIN,
	SYNC_AGAIN,
	SyncState,
	WorkloadAction,
} from './workload.action';

const BUILD_FAILURE_REASON = 'Failed to build snapshot on machine';
const BUILD_HANDOFF_DELAY_OPERATION = 'snapshot.build.handoff_delay';

@Injectable()
export class WorkloadBuildAction extends WorkloadAction {
	constructor(
		protected readonly machineService: MachineService,
		protected readonly workloadRepository: WorkloadRepository,
		private readonly entityManager: EntityManager,
		private readonly machineReservations: MachineReservationService,
		private readonly machineJobDispatch: MachineJobDispatchService,
		private readonly registrySources: RegistrySourceService,
		private readonly targets: MachineSnapshotTargetService,
		private readonly builds: SnapshotBuildProgressService,
		private readonly machineScheduling: MachineSchedulingService,
		private readonly startWaits: WorkloadStartWaitService
	) {
		super(machineService, workloadRepository);
	}

	async run(workload: Workload): Promise<SyncState> {
		const buildInfo = workload.buildInfo;
		if (!buildInfo) {
			throw new Error(
				`Workload ${workload.id} in state ${workload.state} has no build information`
			);
		}
		if (workload.machineId) {
			return this.awaitBuildOnMachine(
				workload,
				buildInfo.snapshotRef,
				workload.machineId
			);
		}
		try {
			return await this.assignMachine(workload, buildInfo);
		} catch (error) {
			if (!isPlacementRefusal(error)) throw error;
			await this.startWaits.settleRefusedPlacement(workload, error);
			return DONT_SYNC_AGAIN;
		}
	}

	private async awaitBuildOnMachine(
		workload: Workload,
		ref: string,
		machineId: string
	): Promise<SyncState> {
		const progress = await this.builds.progressOn(
			machineId,
			ref,
			workload.createdAt
		);
		switch (progress.kind) {
			case 'held':
				await this.updateWorkloadState(workload, {
					state: WorkloadState.UNKNOWN,
				});
				if (progress.builtAt) {
					recordOperationDuration(
						BUILD_HANDOFF_DELAY_OPERATION,
						Math.max(0, millisecondsBetween(progress.builtAt, new Date())),
						{}
					);
				}
				return SYNC_AGAIN;
			case 'failed':
				await this.updateWorkloadState(workload, {
					state: WorkloadState.BUILD_FAILED,
					errorReason: progress.errorReason ?? BUILD_FAILURE_REASON,
				});
				return DONT_SYNC_AGAIN;
			case 'building':
				return DONT_SYNC_AGAIN;
			default:
				await this.updateWorkloadState(workload, {
					state: WorkloadState.PENDING_BUILD,
					machineId: null,
					startWaitUntil: await this.startWaits.deadline(),
				});
				return SYNC_AGAIN;
		}
	}

	private async assignMachine(
		workload: Workload,
		buildInfo: BuildInfo
	): Promise<SyncState> {
		const ref = buildInfo.snapshotRef;
		const parameters = workloadSchedulingParameters(workload);
		const holder = await this.machineScheduling.findBestMachine({
			...parameters,
			snapshotRef: ref,
			snapshotRequired: true,
		});
		if (holder) {
			return this.placeOnMachine(
				workload,
				WorkloadState.UNKNOWN,
				holder.id,
				parameters
			);
		}
		const failure = await this.builds.failureSince(ref, workload.createdAt);
		if (failure) {
			await this.updateWorkloadState(workload, {
				state: WorkloadState.BUILD_FAILED,
				errorReason: failure.errorReason ?? BUILD_FAILURE_REASON,
			});
			return DONT_SYNC_AGAIN;
		}
		const builder = await this.machineBuilding(ref, parameters);
		if (builder) {
			return this.placeOnMachine(
				workload,
				WorkloadState.BUILDING_SNAPSHOT,
				builder,
				parameters
			);
		}
		return this.buildOnNewMachine(workload, buildInfo, parameters);
	}

	private async buildOnNewMachine(
		workload: Workload,
		buildInfo: BuildInfo,
		parameters: CustomerMachineParams
	): Promise<SyncState> {
		const machine = await this.machineScheduling.findBestMachine(
			withBuilderRoom(parameters)
		);
		if (!machine) {
			return DONT_SYNC_AGAIN;
		}
		await this.entityManager.transactional((manager) =>
			this.targets.add(manager, {
				machineId: machine.id,
				snapshotRef: buildInfo.snapshotRef,
				reason: MachineSnapshotTargetReason.BUILD_CACHE,
			})
		);
		await this.dispatchBuild(workload, buildInfo, machine);
		return this.placeOnMachine(
			workload,
			WorkloadState.BUILDING_SNAPSHOT,
			machine.id,
			parameters
		);
	}

	private async dispatchBuild(
		workload: Workload,
		buildInfo: BuildInfo,
		machine: Machine
	): Promise<void> {
		if (!buildInfo.dockerfileContent) {
			throw new Error(
				`Build ${buildInfo.snapshotRef} has no Dockerfile content`
			);
		}
		const sourceRegistries =
			await this.registrySources.getBuildSourceRegistries(
				workload.organizationId
			);
		try {
			await this.machineJobDispatch.buildSnapshot(
				machine,
				buildInfo,
				workload.organizationId,
				{ sources: sourceRegistries }
			);
		} catch (error) {
			if (!(error instanceof JobConflictException)) throw error;
		}
	}

	private async machineBuilding(
		ref: string,
		parameters: CustomerMachineParams
	): Promise<string | null> {
		const machineIds = await this.builds.machinesBuilding(ref);
		if (machineIds.length === 0) return null;
		const [builder] = await this.machineScheduling.eligibleMachines(
			parameters,
			this.entityManager,
			machineIds
		);
		return builder?.machineId ?? null;
	}

	private async placeOnMachine(
		workload: Workload,
		state: WorkloadState,
		machineId: string,
		parameters: CustomerMachineParams
	): Promise<SyncState> {
		try {
			await this.updateWorkloadState(
				workload,
				{ state, startWaitUntil: null },
				{
					reserveMachine: async (manager, coLockedMachineIds) => {
						const reserved = await this.machineReservations.reserveSpecific(
							manager,
							machineId,
							parameters,
							coLockedMachineIds
						);
						if (!reserved) {
							throw new NoAvailableMachineError();
						}
						return reserved;
					},
				}
			);
		} catch (error) {
			await this.startWaits.settleRefusedPlacement(workload, error);
			return DONT_SYNC_AGAIN;
		}
		return SYNC_AGAIN;
	}
}
