/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	SandboxTerminationReason,
	UNEXPECTED_TERMINATION_REASONS,
} from '@snapflow/schemas/sandbox/enums/sandbox-termination-reason.enum';
import type { SandboxTermination } from '@snapflow/schemas/sandbox/schemas/sandbox-termination.schema';
import { UNEXPECTED_STOP_DEFAULT_REASON } from '../../constants/sandbox-state-machine.constants';
import type { Sandbox } from '../../entities/sandbox.entity';

export type SandboxTerminationFields = Pick<
	Sandbox,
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
} as const satisfies SandboxTerminationFields;

export function terminationFields(
	termination: SandboxTermination | undefined
): SandboxTerminationFields {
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

export function crashedTermination(observedAt: string): SandboxTermination {
	return {
		reason: SandboxTerminationReason.CRASHED,
		message: UNEXPECTED_STOP_DEFAULT_REASON,
		at: observedAt,
		restarts: 0,
		restartLimitReached: false,
	};
}

export function sandboxTermination(
	sandbox: SandboxTerminationFields
): SandboxTermination | undefined {
	if (sandbox.terminationReason === null || sandbox.terminatedAt === null) {
		return undefined;
	}
	return {
		reason: sandbox.terminationReason,
		exitCode: sandbox.terminationExitCode ?? undefined,
		signal: sandbox.terminationSignal ?? undefined,
		message: sandbox.terminationMessage ?? '',
		at: sandbox.terminatedAt.toISOString(),
		restarts: sandbox.workloadRestartCount,
		restartLimitReached: sandbox.restartLimitReached,
	};
}

export function isUnexpectedTermination(
	reason: SandboxTerminationReason | null | undefined
): boolean {
	return (
		reason !== null &&
		reason !== undefined &&
		UNEXPECTED_TERMINATION_REASONS.includes(reason)
	);
}
