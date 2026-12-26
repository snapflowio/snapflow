/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { MILLISECONDS_PER_MINUTE } from '@snapflow/schemas/common/constants/time.constants';
import { millisecondsBetween } from '../../../common/utils/time.util';
import { CONVERGENCE_TIMEOUT_MINUTES } from '../../../machine/constants/machine-desired-state.constants';
import type { Machine } from '../../../machine/entities/machine.entity';
import { MachineState } from '../../../machine/enums/machine-state.enum';
import { MachineService } from '../../../machine/services/machine.service';
import { Workload } from '../../entities/workload.entity';
import { WorkloadDesiredState } from '../../enums/workload-desired-state.enum';
import { WorkloadLifecycle } from '../../enums/workload-lifecycle.enum';
import { WorkloadState } from '../../enums/workload-state.enum';
import { WorkloadRepository } from '../../repositories/workload.repository';
import {
	STOPPED_RUNTIME_INTENT,
	type WorkloadRuntimeIntent,
} from '../../utils/runtime/workload-runtime-intent.util';
import { stopReason } from '../../utils/state/stop-reason.util';
import {
	DONT_SYNC_AGAIN,
	machineLost,
	SyncState,
	WorkloadAction,
} from './workload.action';

const STOPPABLE_STATES: ReadonlySet<WorkloadState> = new Set([
	WorkloadState.STARTED,
	WorkloadState.PAUSED,
]);

const SILENT_MACHINE_STOP_STATES: ReadonlySet<WorkloadState> = new Set([
	...STOPPABLE_STATES,
	WorkloadState.STOPPING,
	WorkloadState.RESIZING,
]);

const PAUSED_INTENT: WorkloadRuntimeIntent = {
	lifecycle: WorkloadLifecycle.PAUSED,
};

@Injectable()
export class WorkloadStopAction extends WorkloadAction {
	constructor(
		protected readonly machineService: MachineService,
		protected readonly workloadRepository: WorkloadRepository
	) {
		super(machineService, workloadRepository);
	}

	async run(workload: Workload): Promise<SyncState> {
		const holdsCapacityOnly =
			workload.state === WorkloadState.STARTED &&
			workload.runtimeLifecycle === null;
		if (!workload.machineId || holdsCapacityOnly) {
			await this.updateWorkloadState(workload, {
				state: WorkloadState.STOPPED,
				errorReason: stopReason(workload) ?? undefined,
			});
			return DONT_SYNC_AGAIN;
		}
		if (workload.state === WorkloadState.RESTORING) {
			return this.expireStalledMigration(workload);
		}
		if (!SILENT_MACHINE_STOP_STATES.has(workload.state)) {
			return DONT_SYNC_AGAIN;
		}
		const machine = await this.machineService.findOneOrFail(workload.machineId);
		if (machine.state !== MachineState.READY) {
			await this.settleIfMachineSilent(workload, machine);
			return DONT_SYNC_AGAIN;
		}
		if (!STOPPABLE_STATES.has(workload.state)) {
			return DONT_SYNC_AGAIN;
		}

		await this.updateWorkloadState(
			workload,
			{ state: WorkloadState.STOPPING },
			{ runtimeIntent: STOPPED_RUNTIME_INTENT }
		);
		return DONT_SYNC_AGAIN;
	}

	async settlePause(workload: Workload): Promise<SyncState> {
		if (!workload.machineId) {
			return DONT_SYNC_AGAIN;
		}
		if (workload.state === WorkloadState.STARTED) {
			this.logger.warn(
				`Workload ${workload.id} is started without an issued pause; issuing it`
			);
			await this.updateWorkloadState(
				workload,
				{ state: WorkloadState.PAUSING },
				{ runtimeIntent: PAUSED_INTENT }
			);
			return DONT_SYNC_AGAIN;
		}
		if (workload.state !== WorkloadState.PAUSING) {
			return DONT_SYNC_AGAIN;
		}
		const machine = await this.machineService.findOneOrFail(workload.machineId);
		if (machine.state !== MachineState.READY) {
			await this.settleIfMachineSilent(workload, machine);
		}
		return DONT_SYNC_AGAIN;
	}

	private async settleIfMachineSilent(
		workload: Workload,
		machine: Machine
	): Promise<void> {
		if (!machineLost(machine)) return;
		this.logger.warn(
			`Machine ${machine.id} is silent; settling workload ${workload.id} as stopped without it`
		);
		await this.updateWorkloadState(
			workload,
			{
				state: WorkloadState.STOPPED,
				desiredState: WorkloadDesiredState.STOPPED,
				errorReason: stopReason(workload) ?? undefined,
				abandonsBackup: true,
			},
			workload.state === WorkloadState.STOPPING
				? {}
				: { runtimeIntent: STOPPED_RUNTIME_INTENT }
		);
	}

	private async expireStalledMigration(workload: Workload): Promise<SyncState> {
		if (
			millisecondsBetween(workload.stateChangedAt, new Date()) >
			CONVERGENCE_TIMEOUT_MINUTES.restoring * MILLISECONDS_PER_MINUTE
		) {
			this.logger.warn(
				`Migration of workload ${workload.id} to machine ${workload.machineId} stalled; detaching it`
			);
			await this.updateWorkloadState(workload, {
				state: WorkloadState.STOPPED,
				machineId: null,
				prevMachineId: null,
			});
		}
		return DONT_SYNC_AGAIN;
	}
}
