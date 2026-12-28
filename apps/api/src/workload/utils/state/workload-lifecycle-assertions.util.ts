/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { BadRequestException } from '@nestjs/common';
import { apiError } from '../../../common/utils/error/api-error.util';
import { START_ORIGIN_DESIRED_STATES } from '../../constants/workload-state-machine.constants';
import type { Workload } from '../../entities/workload.entity';
import { WorkloadDesiredState } from '../../enums/workload-desired-state.enum';
import { WorkloadErrorCode } from '../../enums/workload-error-code.enum';
import { WorkloadState } from '../../enums/workload-state.enum';
import { PaymentHoldException } from '../../exceptions/payment-hold.exception';
import { StateChangeInProgressException } from '../../exceptions/state-change-in-progress.exception';
import { WorkloadAbuseHoldException } from '../../exceptions/workload-abuse-hold.exception';

export const FORCE_STOPPABLE_STATES: ReadonlySet<WorkloadState> = new Set([
	WorkloadState.STARTED,
	WorkloadState.PAUSED,
	WorkloadState.STOPPING,
]);

export function stopsGracefully(workload: Workload): boolean {
	return (
		workload.desiredState === WorkloadDesiredState.STOPPED &&
		FORCE_STOPPABLE_STATES.has(workload.state) &&
		workload.holdsRuntime() &&
		!workload.stopRequest?.force
	);
}

export function strandedOnMachine(
	workload: Pick<Workload, 'state' | 'desiredState'>
): boolean {
	return (
		workload.state === WorkloadState.MACHINE_UNAVAILABLE &&
		workload.desiredState === WorkloadDesiredState.STARTED
	);
}

export function awaitsPayment(
	workload: Pick<Workload, 'pausedForPayment' | 'desiredState'>
): boolean {
	return (
		workload.pausedForPayment === true &&
		workload.desiredState === WorkloadDesiredState.STARTED
	);
}

export function assertWorkloadNotErrored(workload: Workload): void {
	if (workload.isErrored()) {
		throw new BadRequestException(
			apiError(
				WorkloadErrorCode.ERRORED,
				'It is in an error state. Recover a sandbox or deploy a service again, or delete it and create a new one.'
			)
		);
	}
}

export function assertWorkloadStartable(workload: Workload): void {
	if (workload.abuseHold) {
		throw new WorkloadAbuseHoldException();
	}
	assertWorkloadNotErrored(workload);
	if (awaitsPayment(workload)) throw new PaymentHoldException();

	if (
		String(workload.state) !== String(workload.desiredState) &&
		(workload.desiredState !== WorkloadDesiredState.ARCHIVED ||
			(workload.state !== WorkloadState.STOPPED &&
				workload.state !== WorkloadState.ARCHIVING))
	) {
		throw new StateChangeInProgressException();
	}

	if (!START_ORIGIN_DESIRED_STATES.has(workload.state)) {
		throw new BadRequestException(
			apiError(
				WorkloadErrorCode.STATE_INVALID,
				'It must be stopped or archived first. Stop it, or wait until its current change ends, then try again.'
			)
		);
	}

	if (workload.pending) {
		throw new StateChangeInProgressException();
	}
}

export function assertWorkloadStoppable(workload: Workload): void {
	assertWorkloadNotErrored(workload);
	if (strandedOnMachine(workload)) return;

	const heldStart = awaitsPayment(workload);
	if (!heldStart && String(workload.state) !== String(workload.desiredState)) {
		throw new StateChangeInProgressException();
	}

	if (
		workload.state !== WorkloadState.STARTED &&
		workload.state !== WorkloadState.PAUSED
	) {
		throw new BadRequestException(
			apiError(
				WorkloadErrorCode.STATE_INVALID,
				'It can only be stopped while it is started or paused. Check its state and try again.'
			)
		);
	}

	if (workload.pending && !heldStart) {
		throw new StateChangeInProgressException();
	}
}
