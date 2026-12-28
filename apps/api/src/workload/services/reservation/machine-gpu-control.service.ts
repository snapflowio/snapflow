/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import {
	ConflictException,
	Injectable,
	Logger,
	NotFoundException,
} from '@nestjs/common';
import { apiError } from '../../../common/utils/error/api-error.util';
import { errorMessage } from '../../../common/utils/error/error.util';
import { ControlWakeService } from '../../../infra/control-wake/services/control-wake.service';
import { retryTransactionConflicts } from '../../../infra/database/utils/serializable-transaction.util';
import { GpuCardErrorCode } from '../../../machine/constants/machine-gpu.constants';
import { MACHINE_HOST_SETTINGS_WAKE_TOPIC } from '../../../machine/constants/machine-host-settings.constants';
import type { ControlGpuCardDto } from '../../../machine/dto/machine-gpu-card.dto';
import { Machine } from '../../../machine/entities/machine.entity';
import { GpuCardAction } from '../../../machine/enums/gpu-card-action.enum';
import {
	assertGpuWorkReported,
	gpuWorkChanging,
	gpuWorkUnderPresentHosts,
} from '../../../machine/queries/machine-gpu-work.query';
import { gpuAvailability } from '../../../machine/utils/machine-gpu.util';
import { Workload } from '../../entities/workload.entity';
import { WorkloadDesiredState } from '../../enums/workload-desired-state.enum';
import { WorkloadState } from '../../enums/workload-state.enum';
import { WorkloadStopCause } from '../../enums/workload-stop-cause.enum';
import { InterruptiblePreemptionService } from './interruptible-preemption.service';

@Injectable()
export class MachineGpuControlService {
	private readonly logger = new Logger(MachineGpuControlService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly wakes: ControlWakeService,
		private readonly preemption: InterruptiblePreemptionService
	) {}

	async control(
		machineId: string,
		{ cardId, action }: ControlGpuCardDto
	): Promise<Machine> {
		return retryTransactionConflicts(() =>
			this.apply(machineId, cardId, action)
		);
	}

	async yieldToPresentHosts(): Promise<void> {
		const manager = this.entityManager.fork();
		for (const { id, machineId } of await gpuWorkUnderPresentHosts(manager)) {
			try {
				await retryTransactionConflicts(() =>
					manager
						.fork()
						.transactional((transaction) =>
							this.stopWork(transaction, machineId, id)
						)
				);
			} catch (error) {
				this.logger.warn(
					`Could not stop workload ${id} for the returning host of machine ${machineId}: ${errorMessage(error)}`
				);
			}
		}
	}

	private apply(
		machineId: string,
		cardId: string,
		action: GpuCardAction
	): Promise<Machine> {
		return this.entityManager.fork().transactional(async (manager) => {
			const machine = await manager.findOneOrFail(
				Machine,
				{ id: machineId },
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			const card = machine.gpuCards.find(({ id }) => id === cardId);
			if (!card) {
				throw new NotFoundException(
					apiError(
						GpuCardErrorCode.NOT_FOUND,
						'The machine does not report this GPU'
					)
				);
			}
			if (action !== GpuCardAction.RENT) {
				await assertGpuWorkReported(manager, machine);
			}
			if (action === GpuCardAction.STOP_NOW && card.workloadId) {
				await this.stopWork(manager, machineId, card.workloadId);
			}
			const others = machine.stoppedGpuCards.filter((id) => id !== cardId);
			machine.stoppedGpuCards =
				action === GpuCardAction.RENT ? others : [...others, cardId];
			Object.assign(machine, gpuAvailability(machine));
			await manager.flush();
			this.wakes.notifyAfterCommit(manager, MACHINE_HOST_SETTINGS_WAKE_TOPIC, [
				machineId,
			]);
			return machine;
		});
	}

	private async stopWork(
		manager: EntityManager,
		machineId: string,
		workloadId: string
	): Promise<void> {
		const workload = await manager.findOne(
			Workload,
			{ id: workloadId, machineId },
			{ lockMode: LockMode.PESSIMISTIC_WRITE }
		);
		if (!workload || workload.desiredState !== WorkloadDesiredState.STARTED) {
			return;
		}
		if (!workload.placementInterruptible) {
			throw new ConflictException(
				apiError(
					GpuCardErrorCode.NOT_INTERRUPTIBLE,
					'The work on this GPU is on-demand, so it runs until the customer ends it. Let it finish, then the GPU stops renting'
				)
			);
		}
		if (workload.state !== WorkloadState.STARTED || workload.pending) {
			throw gpuWorkChanging();
		}
		await this.preemption.preempt(
			manager,
			machineId,
			[workload],
			WorkloadStopCause.HOST_STOPPED_GPU
		);
	}
}
