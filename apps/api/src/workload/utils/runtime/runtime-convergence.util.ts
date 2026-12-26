/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { WorkloadTerminationReason } from '@snapflow/schemas/workload/enums/workload-termination-reason.enum';
import type { WorkloadObservedStatus } from '../../../machine/dto/contract/workload-observed-status.dto';
import { JobErrorCode } from '../../../machine-job/enums/job-error-code.enum';
import {
	DISK_FULL_ERROR_REASON,
	MACHINE_FAULT_ERROR_REASON,
	MACHINE_FULL_ERROR_REASON,
	MISSING_RUNTIME_ERROR_REASON,
} from '../../constants/errors-for-recovery.constants';
import {
	CONVERGED_RUNTIME_STATE,
	CONVERGENCE_OUTCOME,
	type ConvergenceOutcome,
	PENDING_RUNTIME_STATES,
} from '../../constants/workload-state-machine.constants';
import { WorkloadLifecycle } from '../../enums/workload-lifecycle.enum';
import { WorkloadRuntimeState } from '../../enums/workload-runtime-state.enum';

const NO_RUNTIME_LIFECYCLE = 'no lifecycle';

const MACHINE_FAULT_ERROR_CODES: ReadonlySet<JobErrorCode> = new Set([
	JobErrorCode.UNKNOWN,
	JobErrorCode.RUNTIME_UNAVAILABLE,
	JobErrorCode.HOST_IO_FAILED,
]);

const RUNTIME_TERMINATION_REASONS: readonly WorkloadTerminationReason[] = [
	WorkloadTerminationReason.CRASHED,
];

type ObservedRuntime = Pick<WorkloadObservedStatus, 'state' | 'paymentHeld'>;

export function endedByWorkload(
	observed: Pick<WorkloadObservedStatus, 'result' | 'termination'>
): boolean {
	const reason = observed.termination?.reason;
	return (
		observed.result?.errorCode === JobErrorCode.NONE &&
		reason !== undefined &&
		!RUNTIME_TERMINATION_REASONS.includes(reason)
	);
}

export function heldForPayment(
	lifecycle: WorkloadLifecycle | null,
	observed: ObservedRuntime
): boolean {
	return (
		observed.paymentHeld &&
		observed.state === WorkloadRuntimeState.PAUSED &&
		lifecycle === WorkloadLifecycle.STARTED
	);
}

export function runtimeConvergenceOutcome(
	lifecycle: WorkloadLifecycle | null,
	observed: ObservedRuntime
): ConvergenceOutcome {
	const { state } = observed;
	if (
		lifecycle === null ||
		PENDING_RUNTIME_STATES.has(state) ||
		heldForPayment(lifecycle, observed)
	) {
		return CONVERGENCE_OUTCOME.PENDING;
	}
	const removed =
		lifecycle === WorkloadLifecycle.DESTROYED &&
		state === WorkloadRuntimeState.MISSING;
	return removed || state === CONVERGED_RUNTIME_STATE[lifecycle]
		? CONVERGENCE_OUTCOME.SUCCEEDED
		: CONVERGENCE_OUTCOME.FAILED;
}

export function runtimeConvergenceErrorReason(
	lifecycle: WorkloadLifecycle | null,
	state: WorkloadRuntimeState,
	reportedReason: string | undefined,
	errorCode: JobErrorCode | undefined
): string {
	if (state === WorkloadRuntimeState.MISSING) {
		return MISSING_RUNTIME_ERROR_REASON;
	}
	if (errorCode === JobErrorCode.INSUFFICIENT_CAPACITY) {
		return MACHINE_FULL_ERROR_REASON;
	}
	if (errorCode === JobErrorCode.GUEST_STORAGE_EXHAUSTED) {
		return DISK_FULL_ERROR_REASON;
	}
	if (errorCode && MACHINE_FAULT_ERROR_CODES.has(errorCode)) {
		return MACHINE_FAULT_ERROR_REASON;
	}
	if (reportedReason) return reportedReason;
	return `Machine reported ${state} while converging to ${lifecycle ?? NO_RUNTIME_LIFECYCLE}`;
}
