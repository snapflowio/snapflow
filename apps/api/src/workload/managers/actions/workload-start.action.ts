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
import { MILLISECONDS_PER_MINUTE } from '@snapflow/schemas/common/constants/time.constants';
import { errorMessage } from '../../../common/utils/error/error.util';
import { millisecondsBetween } from '../../../common/utils/time.util';
import { CONVERGENCE_TIMEOUT_MINUTES } from '../../../machine/constants/machine-desired-state.constants';
import { MACHINE_RELIABILITY_EVENT_KIND } from '../../../machine/constants/machine-reliability.constants';
import { Machine } from '../../../machine/entities/machine.entity';
import { MachineState } from '../../../machine/enums/machine-state.enum';
import { MachineService } from '../../../machine/services/machine.service';
import { MachinePlatformObservationService } from '../../../machine/services/machine-platform-observation.service';
import type { CustomerMachineParams } from '../../../machine/types/machine-scheduling.types';
import { PlacementKind } from '../../../marketplace/enums/placement-kind.enum';
import { GpuExportRestrictedException } from '../../../placement/exceptions/gpu-export-restricted.exception';
import { NoAvailableMachineError } from '../../../placement/exceptions/no-available-machine.exception';
import { MachineSchedulingService } from '../../../placement/services/machine-scheduling.service';
import { isPlacementRefusal } from '../../../placement/utils/placement-refusal.util';
import { workloadSchedulingParameters } from '../../../placement/utils/workload-scheduling.util';
import { lastDownloadReport } from '../../../snapshot/queries/snapshot-machine-holding.query';
import { BackupState } from '../../../volume/enums/backup-state.enum';
import { CONVERGENCE_TIMEOUT_REASON } from '../../constants/errors-for-recovery.constants';
import { Workload } from '../../entities/workload.entity';
import { WorkloadLifecycle } from '../../enums/workload-lifecycle.enum';
import { WorkloadState } from '../../enums/workload-state.enum';
import { backupHoldsStoppedDisk } from '../../queries/stopped-disk.query';
import { WorkloadRepository } from '../../repositories/workload.repository';
import { WorkloadStartWaitService } from '../../services/lifecycle/workload-start-wait.service';
import { MachineReservationService } from '../../services/reservation/machine-reservation.service';
import { WorkloadRuntimeSpecService } from '../../services/runtime/workload-runtime-spec.service';
import { workloadImages } from '../../utils/runtime/workload-images.util';
import { STARTED_RUNTIME_INTENT } from '../../utils/runtime/workload-runtime-intent.util';
import {
	DONT_SYNC_AGAIN,
	SYNC_AGAIN,
	SyncState,
	WorkloadAction,
} from './workload.action';
import { WorkloadBuildAction } from './workload-build.action';
import { WorkloadRestoreAction } from './workload-restore.action';

interface ConvergenceTimeout {
	minutes: number;
	reason: string;
}

const START_TIMEOUTS: Readonly<
	Partial<Record<WorkloadState, ConvergenceTimeout>>
> = {
	[WorkloadState.CREATING]: {
		minutes: CONVERGENCE_TIMEOUT_MINUTES.creating,
		reason: CONVERGENCE_TIMEOUT_REASON.CREATING,
	},
	[WorkloadState.RESTORING]: {
		minutes: CONVERGENCE_TIMEOUT_MINUTES.restoring,
		reason: CONVERGENCE_TIMEOUT_REASON.STARTING,
	},
	[WorkloadState.STARTING]: {
		minutes: CONVERGENCE_TIMEOUT_MINUTES.starting,
		reason: CONVERGENCE_TIMEOUT_REASON.STARTING,
	},
	[WorkloadState.RESUMING]: {
		minutes: CONVERGENCE_TIMEOUT_MINUTES.resuming,
		reason: CONVERGENCE_TIMEOUT_REASON.RESUMING,
	},
};

const BUILD_STATES = new Set<WorkloadState>([
	WorkloadState.PENDING_BUILD,
	WorkloadState.BUILDING_SNAPSHOT,
]);

function pendingPlacementParameters(workload: Workload): CustomerMachineParams {
	return {
		...workloadSchedulingParameters(workload),
		excludedMachineIds: workload.prevMachineId ? [workload.prevMachineId] : [],
	};
}

function residentParameters(workload: Workload): CustomerMachineParams {
	return {
		...workloadSchedulingParameters(workload),
		diskGiB: 0,
		resident: true,
	};
}

@Injectable()
export class WorkloadStartAction extends WorkloadAction {
	constructor(
		protected readonly machineService: MachineService,
		protected readonly workloadRepository: WorkloadRepository,
		private readonly workloadBuildAction: WorkloadBuildAction,
		private readonly workloadRestoreAction: WorkloadRestoreAction,
		private readonly runtimeSpecs: WorkloadRuntimeSpecService,
		private readonly platformObservations: MachinePlatformObservationService,
		private readonly machineScheduling: MachineSchedulingService,
		private readonly machineReservations: MachineReservationService,
		private readonly startWaits: WorkloadStartWaitService,
		private readonly entityManager: EntityManager
	) {
		super(machineService, workloadRepository);
	}

	async run(workload: Workload): Promise<SyncState> {
		if (
			workload.isBuiltFromDockerfile() &&
			(BUILD_STATES.has(workload.state) ||
				workload.state === WorkloadState.UNKNOWN)
		) {
			await this.loadBuildInfo(workload);
		}

		if (BUILD_STATES.has(workload.state)) {
			return this.workloadBuildAction.run(workload);
		}

		switch (workload.state) {
			case WorkloadState.UNKNOWN:
				return this.createOnAssignedMachine(workload);
			case WorkloadState.PENDING_PLACEMENT:
				return this.placePending(workload);
			case WorkloadState.STOPPED:
				return workload.awaitsAutomaticRestart()
					? DONT_SYNC_AGAIN
					: this.startStopped(workload);
			case WorkloadState.ARCHIVED:
			case WorkloadState.ARCHIVING:
				return this.startStopped(workload);
			case WorkloadState.PAUSED:
				return workload.pausedForPayment
					? DONT_SYNC_AGAIN
					: this.resumePaused(workload);
			case WorkloadState.RESTORING:
			case WorkloadState.CREATING:
			case WorkloadState.STARTING:
			case WorkloadState.RESUMING:
				return this.failIfTimedOut(workload);
			default:
				return DONT_SYNC_AGAIN;
		}
	}

	private async loadBuildInfo(workload: Workload): Promise<void> {
		const result = await this.entityManager.findOne(
			Workload,
			{ id: workload.id },
			{ populate: ['buildInfo'], refresh: true }
		);
		workload.buildInfo = result?.buildInfo;
	}

	private async createOnAssignedMachine(
		workload: Workload
	): Promise<SyncState> {
		if (!(await this.assignedMachineIsReady(workload))) {
			return DONT_SYNC_AGAIN;
		}
		await this.updateWorkloadState(
			workload,
			{ state: WorkloadState.CREATING },
			{
				runtimeIntent: (machineId) =>
					this.runtimeSpecs.imageIntent(workload, machineId),
			}
		);
		return SYNC_AGAIN;
	}

	private async placePending(workload: Workload): Promise<SyncState> {
		try {
			await this.updateWorkloadState(
				workload,
				{ state: WorkloadState.CREATING },
				{
					reserveMachine: (manager, coLockedMachineIds) =>
						this.machineReservations.reserve(
							manager,
							pendingPlacementParameters(workload),
							coLockedMachineIds
						),
					runtimeIntent: (machineId) =>
						this.runtimeSpecs.imageIntent(workload, machineId),
				}
			);
		} catch (error) {
			await this.startWaits.settleRefusedPlacement(workload, error);
			return DONT_SYNC_AGAIN;
		}
		return SYNC_AGAIN;
	}

	private async startStopped(workload: Workload): Promise<SyncState> {
		if (
			!workload.machineId ||
			workload.runtimeLifecycle === WorkloadLifecycle.DESTROYED
		) {
			return this.workloadRestoreAction.run(workload);
		}

		const machine = await this.machineService.findOneOrFail(workload.machineId);
		const movable =
			workload.backupState === BackupState.COMPLETED &&
			(machine.state !== MachineState.READY ||
				(await backupHoldsStoppedDisk(this.entityManager, workload)));
		if (workload.placementKind === PlacementKind.PINNED) {
			if (workload.machineId !== workload.pinnedMachineId) {
				return movable
					? this.workloadRestoreAction.run(workload)
					: DONT_SYNC_AGAIN;
			}
		} else if (
			movable &&
			(await this.shouldMoveToAnotherMachine(workload, machine))
		) {
			return this.workloadRestoreAction.run(workload);
		}
		if (machine.state !== MachineState.READY) {
			return DONT_SYNC_AGAIN;
		}
		return this.startOnAssignedMachine(workload, machine.id);
	}

	private async startOnAssignedMachine(
		workload: Workload,
		machineId: string
	): Promise<SyncState> {
		const parameters = residentParameters(workload);
		try {
			await this.updateWorkloadState(
				workload,
				{ state: WorkloadState.STARTING },
				{
					reserveMachine: async (manager, coLockedMachineIds) => {
						const reserved = await this.machineReservations.reserveSpecific(
							manager,
							machineId,
							parameters,
							coLockedMachineIds.filter((id) => id !== machineId)
						);
						if (!reserved) throw new NoAvailableMachineError(parameters);
						return reserved;
					},
					runtimeIntent: STARTED_RUNTIME_INTENT,
				}
			);
		} catch (error) {
			if (isPlacementRefusal(error)) {
				await this.startWaits.withdraw(workload, {
					errorReason: errorMessage(error),
				});
				return DONT_SYNC_AGAIN;
			}
			if (error instanceof NoAvailableMachineError) return DONT_SYNC_AGAIN;
			throw error;
		}
		return SYNC_AGAIN;
	}

	private async machineTakesWorkload(
		workload: Workload,
		machine: Machine
	): Promise<boolean> {
		if (
			machine.unschedulable ||
			machine.state !== MachineState.READY ||
			!(await this.machineScheduling.machineIsEligible(machine.id))
		) {
			return false;
		}
		return this.machineScheduling.machineAccepts(
			machine.id,
			residentParameters(workload)
		);
	}

	private async shouldMoveToAnotherMachine(
		workload: Workload,
		machine: Machine
	): Promise<boolean> {
		if (await this.machineTakesWorkload(workload, machine)) {
			return false;
		}
		const parameters = workloadSchedulingParameters(workload);
		try {
			const alternative = await this.machineScheduling.findBestMachine({
				...parameters,
				excludedMachineIds: [machine.id],
			});
			return alternative !== null;
		} catch (error) {
			if (error instanceof GpuExportRestrictedException) return false;
			throw error;
		}
	}

	private async resumePaused(workload: Workload): Promise<SyncState> {
		if (!(await this.assignedMachineIsReady(workload))) {
			return DONT_SYNC_AGAIN;
		}
		await this.updateWorkloadState(
			workload,
			{ state: WorkloadState.RESUMING },
			{ runtimeIntent: STARTED_RUNTIME_INTENT }
		);
		return SYNC_AGAIN;
	}

	private async assignedMachineIsReady(workload: Workload): Promise<boolean> {
		if (!workload.machineId) {
			throw new Error(`Workload ${workload.id} has no assigned machine`);
		}
		const machine = await this.machineService.findOneOrFail(workload.machineId);
		return machine.state === MachineState.READY;
	}

	private async lastDownloadReport({
		id,
		machineId,
		state,
	}: Workload): Promise<Date | null> {
		if (state !== WorkloadState.CREATING || !machineId) return null;
		const manager = this.entityManager.fork();
		const { runtimeSpec } = await manager.findOneOrFail(
			Workload,
			{ id },
			{ populate: ['runtimeSpec'] }
		);
		return lastDownloadReport(manager, machineId, workloadImages(runtimeSpec));
	}

	private async failIfTimedOut(workload: Workload): Promise<SyncState> {
		const timeout = START_TIMEOUTS[workload.state];
		if (!timeout) return DONT_SYNC_AGAIN;
		const expired = (since: Date) =>
			millisecondsBetween(since, new Date()) >
			timeout.minutes * MILLISECONDS_PER_MINUTE;
		if (!expired(workload.stateChangedAt)) return DONT_SYNC_AGAIN;
		const downloadedAt = await this.lastDownloadReport(workload);
		if (downloadedAt && !expired(downloadedAt)) return DONT_SYNC_AGAIN;
		const { machineId } = workload;
		await this.entityManager.transactional(async () => {
			if (machineId) {
				await this.platformObservations.observeSandbox(
					MACHINE_RELIABILITY_EVENT_KIND.CONVERGENCE_DEADLINE_MISSED,
					workload.id,
					machineId
				);
			}
			await this.updateWorkloadState(workload, {
				state: WorkloadState.ERROR,
				errorReason: timeout.reason,
				recoverable: false,
			});
		});
		return DONT_SYNC_AGAIN;
	}
}
