/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SandboxTerminationReason } from '@snapflow/schemas/sandbox/enums/sandbox-termination-reason.enum';
import type { SandboxObservedStatus } from '../../../machine/dto/contract/sandbox-observed-status.dto';
import { JobErrorCode } from '../../../machine-job/enums/job-error-code.enum';
import { MISSING_RUNTIME_ERROR_REASON } from '../../constants/errors-for-recovery.constants';
import {
	CONVERGED_RUNTIME_STATE,
	CONVERGENCE_OUTCOME,
	type ConvergenceOutcome,
	PENDING_RUNTIME_STATES,
} from '../../constants/sandbox-state-machine.constants';
import { SandboxLifecycle } from '../../enums/sandbox-lifecycle.enum';
import { SandboxRuntimeState } from '../../enums/sandbox-runtime-state.enum';

const NO_RUNTIME_LIFECYCLE = 'no lifecycle';

const RUNTIME_TERMINATION_REASONS: readonly SandboxTerminationReason[] = [
	SandboxTerminationReason.CRASHED,
];

type ObservedRuntime = Pick<SandboxObservedStatus, 'state' | 'paymentHeld'>;

export function endedByWorkload(
	observed: Pick<SandboxObservedStatus, 'result' | 'termination'>
): boolean {
	const reason = observed.termination?.reason;
	return (
		observed.result?.errorCode === JobErrorCode.NONE &&
		reason !== undefined &&
		!RUNTIME_TERMINATION_REASONS.includes(reason)
	);
}

export function heldForPayment(
	lifecycle: SandboxLifecycle | null,
	observed: ObservedRuntime
): boolean {
	return (
		observed.paymentHeld &&
		observed.state === SandboxRuntimeState.PAUSED &&
		lifecycle === SandboxLifecycle.STARTED
	);
}

export function runtimeConvergenceOutcome(
	lifecycle: SandboxLifecycle | null,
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
		lifecycle === SandboxLifecycle.DESTROYED &&
		state === SandboxRuntimeState.MISSING;
	return removed || state === CONVERGED_RUNTIME_STATE[lifecycle]
		? CONVERGENCE_OUTCOME.SUCCEEDED
		: CONVERGENCE_OUTCOME.FAILED;
}

export function runtimeConvergenceErrorReason(
	lifecycle: SandboxLifecycle | null,
	state: SandboxRuntimeState,
	reportedReason: string | undefined
): string {
	if (state === SandboxRuntimeState.MISSING) {
		return MISSING_RUNTIME_ERROR_REASON;
	}
	if (reportedReason) return reportedReason;
	return `Machine reported ${state} while converging to ${lifecycle ?? NO_RUNTIME_LIFECYCLE}`;
}
