/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { SandboxSourceKind } from '../../machine/dto/contract/sandbox-spec.dto';
import { JobErrorCode } from '../../machine-job/enums/job-error-code.enum';
import { BackupState } from '../../volume/enums/backup-state.enum';
import { SandboxDesiredState } from '../enums/sandbox-desired-state.enum';
import { SandboxLifecycle } from '../enums/sandbox-lifecycle.enum';
import { SandboxRuntimeState } from '../enums/sandbox-runtime-state.enum';
import { SandboxState } from '../enums/sandbox-state.enum';

export const OBSERVED_TRANSITION = {
	NONE: 'none',
	STARTED: 'started',
	STOPPED: 'stopped',
	MIGRATED: 'migrated',
	RESIZED: 'resized',
	RECOVERED: 'recovered',
	PAUSED: 'paused',
	HELD_FOR_PAYMENT: 'held_for_payment',
	DESTROYED: 'destroyed',
	ARCHIVED: 'archived',
	STOPPED_UNEXPECTEDLY: 'stopped_unexpectedly',
	FAILED: 'failed',
	CREATE_FAILED: 'create_failed',
	START_RETRY: 'start_retry',
	MIGRATION_FAILED: 'migration_failed',
	RESIZE_FAILED: 'resize_failed',
	RECOVERY_FAILED: 'recovery_failed',
} as const;
export type ObservedTransition =
	(typeof OBSERVED_TRANSITION)[keyof typeof OBSERVED_TRANSITION];

export const CONVERGENCE_OUTCOME = {
	PENDING: 'pending',
	SUCCEEDED: 'succeeded',
	FAILED: 'failed',
} as const;
export type ConvergenceOutcome =
	(typeof CONVERGENCE_OUTCOME)[keyof typeof CONVERGENCE_OUTCOME];

export const CONVERGED_RUNTIME_STATE: Readonly<
	Record<SandboxLifecycle, SandboxRuntimeState>
> = {
	[SandboxLifecycle.STARTED]: SandboxRuntimeState.STARTED,
	[SandboxLifecycle.STOPPED]: SandboxRuntimeState.STOPPED,
	[SandboxLifecycle.PAUSED]: SandboxRuntimeState.PAUSED,
	[SandboxLifecycle.DESTROYED]: SandboxRuntimeState.DESTROYED,
};

export const PENDING_RUNTIME_STATES: ReadonlySet<SandboxRuntimeState> = new Set(
	[SandboxRuntimeState.CREATING]
);

export const STARTING_STATES: ReadonlySet<SandboxState> = new Set([
	SandboxState.CREATING,
	SandboxState.STARTING,
	SandboxState.RESTORING,
	SandboxState.RESUMING,
]);

export const PAYMENT_HOLDABLE_STATES: ReadonlySet<SandboxState> = new Set([
	SandboxState.STARTED,
	...STARTING_STATES,
]);

export const RUNNING_LIFECYCLES: ReadonlySet<SandboxLifecycle> = new Set([
	SandboxLifecycle.STARTED,
	SandboxLifecycle.PAUSED,
]);

export const UNEXPECTED_STOP_IGNORED_STATES: ReadonlySet<SandboxState> =
	new Set([
		SandboxState.STOPPED,
		SandboxState.STOPPING,
		SandboxState.ERROR,
		SandboxState.BUILD_FAILED,
		SandboxState.DESTROYING,
		SandboxState.DESTROYED,
		SandboxState.ARCHIVING,
		SandboxState.ARCHIVED,
	]);

export const UNEXPECTED_STOP_DEFAULT_REASON =
	'The sandbox stopped unexpectedly';

export const RESIZE_FAILED_DEFAULT_REASON =
	'The machine refused the resize, so the sandbox kept its previous resources';

export const PAYMENT_RESUMABLE_STATES: ReadonlySet<SandboxState> = new Set([
	SandboxState.ERROR,
	SandboxState.MACHINE_UNAVAILABLE,
]);

export const OBSERVED_START_RESUMABLE_STATES: ReadonlySet<SandboxState> =
	new Set([
		SandboxState.ERROR,
		SandboxState.STOPPED,
		SandboxState.MACHINE_UNAVAILABLE,
	]);

export const FAILURE_ABSORBING_STATES: ReadonlySet<SandboxState> = new Set([
	SandboxState.ERROR,
	SandboxState.DESTROYED,
	SandboxState.ARCHIVED,
]);

export const STOPPED_CONVERGENCE_TRANSITION: Readonly<
	Partial<Record<SandboxState, ObservedTransition>>
> = {
	[SandboxState.STOPPING]: OBSERVED_TRANSITION.STOPPED,
	[SandboxState.RESTORING]: OBSERVED_TRANSITION.MIGRATED,
	[SandboxState.RESIZING]: OBSERVED_TRANSITION.RESIZED,
	[SandboxState.MACHINE_UNAVAILABLE]: OBSERVED_TRANSITION.STOPPED,
};

export const INTERRUPTED_OPERATION_FAILURE: Readonly<
	Partial<Record<SandboxState, ObservedTransition>>
> = {
	[SandboxState.CREATING]: OBSERVED_TRANSITION.CREATE_FAILED,
	[SandboxState.RESIZING]: OBSERVED_TRANSITION.RESIZE_FAILED,
};

export const START_RETRY_STATES: ReadonlySet<SandboxState> = new Set([
	SandboxState.CREATING,
	SandboxState.STARTING,
]);

export const START_RETRY_ERROR_CODES: ReadonlySet<JobErrorCode> = new Set([
	JobErrorCode.INSUFFICIENT_CAPACITY,
	JobErrorCode.DEADLINE_EXCEEDED,
]);

export const MACHINE_EXCLUDING_START_ERROR_CODES: ReadonlySet<JobErrorCode> =
	new Set([JobErrorCode.DEADLINE_EXCEEDED]);

export const TIMED_OUT_START_ATTEMPTS = 3;

export const RELOCATABLE_CREATE_SOURCES: ReadonlySet<SandboxSourceKind> =
	new Set(['image']);

export const RESTING_STATE_BY_DESIRED_STATE: Readonly<
	Partial<Record<SandboxDesiredState, SandboxState>>
> = {
	[SandboxDesiredState.STARTED]: SandboxState.STARTED,
	[SandboxDesiredState.STOPPED]: SandboxState.STOPPED,
};

export const PENDING_DESTROYABLE_STATES: ReadonlySet<SandboxState> = new Set([
	SandboxState.PENDING_BUILD,
	SandboxState.PENDING_PLACEMENT,
	SandboxState.STARTED,
	SandboxState.STOPPED,
	SandboxState.PAUSED,
]);

export const PLACEMENT_WAITING_STATES: readonly SandboxState[] = [
	SandboxState.PENDING_BUILD,
	SandboxState.PENDING_PLACEMENT,
];

export const ATTACHMENT_RELEASING_STATES: ReadonlySet<SandboxState> = new Set([
	SandboxState.DESTROYED,
	SandboxState.ARCHIVED,
]);

export const ERRORED_SANDBOX_STATES: ReadonlySet<SandboxState> = new Set([
	SandboxState.ERROR,
	SandboxState.BUILD_FAILED,
]);

export const SYNCHRONIZATION_TERMINAL_STATES: ReadonlySet<SandboxState> =
	new Set([SandboxState.DESTROYED, SandboxState.BUILD_FAILED]);

export const ERROR_RECOVERY_TARGETS: ReadonlySet<SandboxDesiredState> = new Set(
	[SandboxDesiredState.ARCHIVED, SandboxDesiredState.DESTROYED]
);

export const START_ORIGIN_DESIRED_STATES: ReadonlyMap<
	SandboxState,
	SandboxDesiredState
> = new Map([
	[SandboxState.STOPPED, SandboxDesiredState.STOPPED],
	[SandboxState.ARCHIVED, SandboxDesiredState.ARCHIVED],
	[SandboxState.ARCHIVING, SandboxDesiredState.ARCHIVED],
	[SandboxState.PAUSED, SandboxDesiredState.PAUSED],
]);

export const ARCHIVABLE_STATES: readonly SandboxState[] = [
	SandboxState.ARCHIVING,
	SandboxState.STOPPED,
	SandboxState.ERROR,
];

export const ARCHIVE_ACTIONABLE_BACKUP_STATES: readonly BackupState[] = [
	BackupState.COMPLETED,
	BackupState.ERROR,
];

export const ARCHIVE_STRANDABLE_BACKUP_STATES: readonly BackupState[] = [
	BackupState.PENDING,
	BackupState.NONE,
];
