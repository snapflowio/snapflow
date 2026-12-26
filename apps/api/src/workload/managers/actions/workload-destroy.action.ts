/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { MachineState } from '../../../machine/enums/machine-state.enum';
import { MachineService } from '../../../machine/services/machine.service';
import { Workload } from '../../entities/workload.entity';
import { WorkloadLifecycle } from '../../enums/workload-lifecycle.enum';
import { WorkloadState } from '../../enums/workload-state.enum';
import { WorkloadRepository } from '../../repositories/workload.repository';
import {
	DONT_SYNC_AGAIN,
	machineLost,
	SyncState,
	WorkloadAction,
} from './workload.action';

@Injectable()
export class WorkloadDestroyAction extends WorkloadAction {
	constructor(
		protected readonly machineService: MachineService,
		protected readonly workloadRepository: WorkloadRepository
	) {
		super(machineService, workloadRepository);
	}

	async run(workload: Workload): Promise<SyncState> {
		if (workload.state === WorkloadState.DESTROYED) {
			return DONT_SYNC_AGAIN;
		}

		if (!workload.machineId || !workload.holdsRuntime()) {
			await this.updateWorkloadState(workload, {
				state: WorkloadState.DESTROYED,
			});
			return DONT_SYNC_AGAIN;
		}

		const machine = await this.machineService.findOneOrFail(workload.machineId);
		const ready = machine.state === MachineState.READY;
		if (machineLost(machine)) {
			this.logger.warn(
				`Machine ${machine.id} is silent; destroying workload ${workload.id} without it`
			);
			await this.updateWorkloadState(workload, {
				state: WorkloadState.DESTROYED,
			});
			return DONT_SYNC_AGAIN;
		}

		if (
			workload.state === WorkloadState.DESTROYING ||
			(!ready && workload.state !== WorkloadState.MACHINE_UNAVAILABLE)
		) {
			return DONT_SYNC_AGAIN;
		}

		await this.updateWorkloadState(
			workload,
			{ state: WorkloadState.DESTROYING },
			{ runtimeIntent: { lifecycle: WorkloadLifecycle.DESTROYED } }
		);
		return DONT_SYNC_AGAIN;
	}
}
