/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	UNEXPECTED_TERMINATION_REASONS,
	WorkloadTerminationReason,
} from '@snapflow/schemas/workload/enums/workload-termination-reason.enum';
import type { WorkloadTermination } from '@snapflow/schemas/workload/schemas/workload-termination.schema';
import { UNEXPECTED_STOP_DEFAULT_REASON } from '../../constants/workload-state-machine.constants';
import type { Workload } from '../../entities/workload.entity';

export type WorkloadTerminationFields = Pick<
	Workload,
	| 'terminationReason'
	| 'terminationExitCode'
	| 'terminationSignal'
	| 'terminationMessage'
	| 'terminatedAt'
	| 'workloadRestartCount'
	| 'restartLimitReached'
>;

export const CLEARED_TERMINATION = {
	terminationReason: null,
	terminationExitCode: null,
	terminationSignal: null,
	terminationMessage: null,
	terminatedAt: null,
	workloadRestartCount: 0,
	restartLimitReached: false,
} as const satisfies WorkloadTerminationFields;

export function terminationFields(
	termination: WorkloadTermination | undefined
): WorkloadTerminationFields {
	if (!termination) return CLEARED_TERMINATION;
	return {
		terminationReason: termination.reason,
		terminationExitCode: termination.exitCode ?? null,
		terminationSignal: termination.signal ?? null,
		terminationMessage: termination.message,
		terminatedAt: new Date(termination.at),
		workloadRestartCount: termination.restarts,
		restartLimitReached: termination.restartLimitReached,
	};
}

export function crashedTermination(observedAt: string): WorkloadTermination {
	return {
		reason: WorkloadTerminationReason.CRASHED,
		message: UNEXPECTED_STOP_DEFAULT_REASON,
		at: observedAt,
		restarts: 0,
		restartLimitReached: false,
	};
}

export function workloadTermination(
	workload: WorkloadTerminationFields
): WorkloadTermination | undefined {
	if (workload.terminationReason === null || workload.terminatedAt === null) {
		return undefined;
	}
	return {
		reason: workload.terminationReason,
		exitCode: workload.terminationExitCode ?? undefined,
		signal: workload.terminationSignal ?? undefined,
		message: workload.terminationMessage ?? '',
		at: workload.terminatedAt.toISOString(),
		restarts: workload.workloadRestartCount,
		restartLimitReached: workload.restartLimitReached,
	};
}

export function isUnexpectedTermination(
	reason: WorkloadTerminationReason | null | undefined
): boolean {
	return (
		reason !== null &&
		reason !== undefined &&
		UNEXPECTED_TERMINATION_REASONS.includes(reason)
	);
}
