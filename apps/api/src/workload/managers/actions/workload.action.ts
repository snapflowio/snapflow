/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable, Logger } from '@nestjs/common';
import { millisecondsBetween } from '../../../common/utils/time.util';
import type { Machine } from '../../../machine/entities/machine.entity';
import { MachineState } from '../../../machine/enums/machine-state.enum';
import { MachineService } from '../../../machine/services/machine.service';
import type { PriceEndReason } from '../../../marketplace/enums/price-end-reason.enum';
import { BackupState } from '../../../volume/enums/backup-state.enum';
import { MACHINE_UNAVAILABLE_GRACE_MILLISECONDS } from '../../constants/workload.constants';
import { Workload } from '../../entities/workload.entity';
import { WorkloadDesiredState } from '../../enums/workload-desired-state.enum';
import { WorkloadState } from '../../enums/workload-state.enum';
import { WorkloadConflictException } from '../../exceptions/workload-conflict.exception';
import type { RuntimeIntentSource } from '../../queries/runtime-intent.query';
import {
	type MachineReservation,
	WorkloadRepository,
} from '../../repositories/workload.repository';
import { abandonedBackup } from '../../utils/state/abandoned-backup.util';

export const SYNC_AGAIN = 'sync-again';
export const DONT_SYNC_AGAIN = 'dont-sync-again';
export type SyncState = typeof SYNC_AGAIN | typeof DONT_SYNC_AGAIN;

interface WorkloadStateTransition {
	state: WorkloadState;
	desiredState?: WorkloadDesiredState;
	machineId?: string | null;
	prevMachineId?: string | null;
	errorReason?: string;
	recoverable?: boolean;
	startWaitUntil?: Date | null;
	abandonsBackup?: boolean;
}

interface WorkloadTransitionOptions {
	reserveMachine?: MachineReservation;
	runtimeIntent?: RuntimeIntentSource;
	priceEndReason?: PriceEndReason;
}

const ERROR_STATE_FALLBACK_REASON =
	'It went into an error state during an update';

export function machineSilent(
	machine: Pick<Machine, 'lastHealthyAt'> | null,
	graceMilliseconds: number
): boolean {
	return (
		machine === null ||
		machine.lastHealthyAt === null ||
		millisecondsBetween(machine.lastHealthyAt, new Date()) > graceMilliseconds
	);
}

export function machineLost(
	machine: Pick<Machine, 'state' | 'lastHealthyAt'> | null
): boolean {
	return (
		machine?.state !== MachineState.READY &&
		machineSilent(machine, MACHINE_UNAVAILABLE_GRACE_MILLISECONDS)
	);
}

@Injectable()
export abstract class WorkloadAction {
	protected readonly logger = new Logger(WorkloadAction.name);

	constructor(
		protected readonly machineService: MachineService,
		protected readonly workloadRepository: WorkloadRepository
	) {}

	abstract run(workload: Workload): Promise<SyncState>;

	protected async updateWorkloadState(
		workload: Workload,
		transition: WorkloadStateTransition,
		options: WorkloadTransitionOptions = {}
	): Promise<Workload> {
		if (
			!workload.pending &&
			workload.desiredState !== WorkloadDesiredState.ARCHIVED
		) {
			this.logger.warn(
				`workload ${workload.id} is no longer pending - aborting ${transition.state} transition`
			);
			throw new WorkloadConflictException();
		}

		return this.workloadRepository.update(workload.id, {
			updateData: this.transitionUpdate(workload, transition),
			entity: workload,
			reserveMachine: options.reserveMachine,
			runtimeIntent: options.runtimeIntent,
			priceEndReason: options.priceEndReason,
		});
	}

	private transitionUpdate(
		workload: Workload,
		transition: WorkloadStateTransition
	): Partial<Workload> {
		const updateData: Partial<Workload> = { state: transition.state };

		if (transition.desiredState !== undefined) {
			updateData.desiredState = transition.desiredState;
		}

		if (transition.machineId !== undefined) {
			updateData.machineId = transition.machineId;
		}
		if (transition.prevMachineId !== undefined) {
			updateData.prevMachineId = transition.prevMachineId;
		}
		if (transition.startWaitUntil !== undefined) {
			updateData.startWaitUntil = transition.startWaitUntil;
		}
		if (transition.errorReason !== undefined) {
			updateData.errorReason = transition.errorReason;
			if (transition.state === WorkloadState.ERROR) {
				updateData.recoverable = transition.recoverable ?? false;
			}
		}
		if (workload.state === WorkloadState.ERROR && !workload.errorReason) {
			updateData.errorReason = ERROR_STATE_FALLBACK_REASON;
			updateData.recoverable = false;
		}
		if (transition.state === WorkloadState.DESTROYED) {
			updateData.backupState = BackupState.NONE;
		}
		if (transition.abandonsBackup) {
			Object.assign(updateData, abandonedBackup(workload));
		}
		if (transition.recoverable !== undefined) {
			updateData.recoverable = transition.recoverable;
		}
		return updateData;
	}
}
