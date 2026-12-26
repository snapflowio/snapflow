/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { errorMessage } from '../../../common/utils/error/error.util';
import { addMinutes } from '../../../common/utils/time.util';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { NoAvailableMachineError } from '../../../placement/exceptions/no-available-machine.exception';
import { isPlacementRefusal } from '../../../placement/utils/placement-refusal.util';
import { START_WAIT_MINUTES } from '../../constants/workload.constants';
import {
	PLACEMENT_WAITING_STATES,
	START_ORIGIN_DESIRED_STATES,
} from '../../constants/workload-state-machine.constants';
import type { Workload } from '../../entities/workload.entity';
import { WorkloadDesiredState } from '../../enums/workload-desired-state.enum';
import { WorkloadState } from '../../enums/workload-state.enum';
import { WorkloadConflictException } from '../../exceptions/workload-conflict.exception';
import { WorkloadRepository } from '../../repositories/workload.repository';

const NO_CAPACITY_REASON =
	'No machine matching the request became available. Try again, or relax the placement';

type StartIntent = Pick<
	Workload,
	'pending' | 'desiredState' | 'state' | 'pausedForPayment'
>;

function startRequested(workload: StartIntent): boolean {
	return (
		workload.pending === true &&
		!workload.pausedForPayment &&
		workload.desiredState === WorkloadDesiredState.STARTED
	);
}

export function startOriginDesiredState(
	workload: StartIntent
): WorkloadDesiredState | undefined {
	return startRequested(workload)
		? START_ORIGIN_DESIRED_STATES.get(workload.state)
		: undefined;
}

function awaitsPlacement(
	workload: Pick<Workload, 'state' | 'machineId'>
): boolean {
	return (
		workload.machineId === null &&
		PLACEMENT_WAITING_STATES.includes(workload.state)
	);
}

type StartWithdrawal = Pick<Workload, 'errorReason'> &
	Partial<Pick<Workload, 'fundsStoppedAt'>>;

@Injectable()
export class WorkloadStartWaitService {
	private readonly logger = new Logger(WorkloadStartWaitService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly workloadRepository: WorkloadRepository
	) {}

	async deadline(): Promise<Date> {
		return addMinutes(
			await databaseNow(this.entityManager),
			START_WAIT_MINUTES
		);
	}

	async settle(workload: Workload, now: Date): Promise<void> {
		if (awaitsPlacement(workload)) {
			if (workload.startWaitUntil && workload.startWaitUntil > now) return;
			await this.failPendingPlacement(workload, NO_CAPACITY_REASON);
			return;
		}
		if (!startOriginDesiredState(workload)) {
			if (!startRequested(workload)) await this.clear(workload);
			return;
		}
		if (workload.startWaitUntil && workload.startWaitUntil > now) return;
		if (await this.withdraw(workload, { errorReason: NO_CAPACITY_REASON })) {
			this.logger.log(
				`Withdrew the start of workload ${workload.id}: it did not leave ${workload.state} before its wait ended`
			);
		}
	}

	private async clear(workload: Workload): Promise<void> {
		try {
			await this.workloadRepository.updateWhere(workload.id, {
				updateData: { startWaitUntil: null },
				whereCondition: {
					state: workload.state,
					startWaitUntil: workload.startWaitUntil,
				},
			});
		} catch (error) {
			if (error instanceof WorkloadConflictException) return;
			throw error;
		}
	}

	async withdraw(
		workload: Workload,
		changes: StartWithdrawal
	): Promise<Workload | null> {
		const desiredState = startOriginDesiredState(workload);
		if (!desiredState) return null;
		try {
			return await this.workloadRepository.updateWhere(workload.id, {
				updateData: {
					desiredState,
					pending: false,
					startWaitUntil: null,
					...changes,
				},
				whereCondition: {
					pending: true,
					pausedForPayment: false,
					desiredState: WorkloadDesiredState.STARTED,
					state: workload.state,
				},
			});
		} catch (error) {
			if (error instanceof WorkloadConflictException) return null;
			throw error;
		}
	}

	async settleRefusedPlacement(
		workload: Workload,
		error: unknown
	): Promise<void> {
		if (error instanceof NoAvailableMachineError) return;
		if (!isPlacementRefusal(error)) throw error;
		await this.failPendingPlacement(workload, errorMessage(error));
	}

	private async failPendingPlacement(
		workload: Workload,
		reason: string
	): Promise<void> {
		try {
			await this.workloadRepository.updateWhere(workload.id, {
				updateData: {
					state: WorkloadState.ERROR,
					desiredState: WorkloadDesiredState.STOPPED,
					pending: false,
					startWaitUntil: null,
					errorReason: reason,
				},
				whereCondition: {
					pending: true,
					state: { $in: [...PLACEMENT_WAITING_STATES] },
					machineId: null,
				},
			});
		} catch (error) {
			if (error instanceof WorkloadConflictException) return;
			throw error;
		}
		this.logger.log(
			`Workload ${workload.id} could not be placed before its wait ended: ${reason}`
		);
	}
}
