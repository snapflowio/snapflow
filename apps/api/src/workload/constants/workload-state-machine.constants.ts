/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { WorkloadSourceKind } from '../../machine/dto/contract/workload-spec.dto';
import { JobErrorCode } from '../../machine-job/enums/job-error-code.enum';
import { BackupState } from '../../volume/enums/backup-state.enum';
import { WorkloadDesiredState } from '../enums/workload-desired-state.enum';
import { WorkloadLifecycle } from '../enums/workload-lifecycle.enum';
import { WorkloadRuntimeState } from '../enums/workload-runtime-state.enum';
import { WorkloadState } from '../enums/workload-state.enum';

export const OBSERVED_TRANSITION = {
	NONE: 'none',
	STARTED: 'started',
	STOPPED: 'stopped',
	BACKUP_OUTDATED: 'backup_outdated',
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
	Record<WorkloadLifecycle, WorkloadRuntimeState>
> = {
	[WorkloadLifecycle.STARTED]: WorkloadRuntimeState.STARTED,
	[WorkloadLifecycle.STOPPED]: WorkloadRuntimeState.STOPPED,
	[WorkloadLifecycle.PAUSED]: WorkloadRuntimeState.PAUSED,
	[WorkloadLifecycle.DESTROYED]: WorkloadRuntimeState.DESTROYED,
};

export const PENDING_RUNTIME_STATES: ReadonlySet<WorkloadRuntimeState> =
	new Set([WorkloadRuntimeState.CREATING]);

export const STARTING_STATES: ReadonlySet<WorkloadState> = new Set([
	WorkloadState.CREATING,
	WorkloadState.STARTING,
	WorkloadState.RESTORING,
	WorkloadState.RESUMING,
]);

export const PAYMENT_HOLDABLE_STATES: ReadonlySet<WorkloadState> = new Set([
	WorkloadState.STARTED,
	...STARTING_STATES,
]);

export const RUNNING_LIFECYCLES: ReadonlySet<WorkloadLifecycle> = new Set([
	WorkloadLifecycle.STARTED,
	WorkloadLifecycle.PAUSED,
]);

export const SPEC_APPLYING_LIFECYCLES: ReadonlySet<WorkloadLifecycle> = new Set(
	[WorkloadLifecycle.STARTED, WorkloadLifecycle.STOPPED]
);

export const UNEXPECTED_STOP_IGNORED_STATES: ReadonlySet<WorkloadState> =
	new Set([
		WorkloadState.STOPPED,
		WorkloadState.STOPPING,
		WorkloadState.ERROR,
		WorkloadState.BUILD_FAILED,
		WorkloadState.DESTROYING,
		WorkloadState.DESTROYED,
		WorkloadState.ARCHIVING,
		WorkloadState.ARCHIVED,
	]);

export const UNEXPECTED_STOP_DEFAULT_REASON = 'It stopped unexpectedly';

export const RESIZE_FAILED_DEFAULT_REASON =
	'The machine refused the resize, so the previous resources were kept';

export const PAYMENT_RESUMABLE_STATES: ReadonlySet<WorkloadState> = new Set([
	WorkloadState.ERROR,
	WorkloadState.MACHINE_UNAVAILABLE,
]);

export const OBSERVED_START_RESUMABLE_STATES: ReadonlySet<WorkloadState> =
	new Set([
		WorkloadState.ERROR,
		WorkloadState.STOPPED,
		WorkloadState.MACHINE_UNAVAILABLE,
	]);

export const FAILURE_ABSORBING_STATES: ReadonlySet<WorkloadState> = new Set([
	WorkloadState.ERROR,
	WorkloadState.DESTROYED,
	WorkloadState.ARCHIVED,
]);

export const STOPPED_CONVERGENCE_TRANSITION: Readonly<
	Partial<Record<WorkloadState, ObservedTransition>>
> = {
	[WorkloadState.STOPPING]: OBSERVED_TRANSITION.STOPPED,
	[WorkloadState.RESTORING]: OBSERVED_TRANSITION.MIGRATED,
	[WorkloadState.RESIZING]: OBSERVED_TRANSITION.RESIZED,
	[WorkloadState.MACHINE_UNAVAILABLE]: OBSERVED_TRANSITION.STOPPED,
};

export const INTERRUPTED_OPERATION_FAILURE: Readonly<
	Partial<Record<WorkloadState, ObservedTransition>>
> = {
	[WorkloadState.CREATING]: OBSERVED_TRANSITION.CREATE_FAILED,
	[WorkloadState.RESIZING]: OBSERVED_TRANSITION.RESIZE_FAILED,
};

export const DISK_HOLDING_STATES: ReadonlySet<WorkloadState> = new Set([
	WorkloadState.STOPPED,
	WorkloadState.ARCHIVING,
	WorkloadState.ERROR,
]);

export const START_RETRY_STATES: ReadonlySet<WorkloadState> = new Set([
	WorkloadState.CREATING,
	WorkloadState.STARTING,
]);

export const START_RETRY_ERROR_CODES: ReadonlySet<JobErrorCode> = new Set([
	JobErrorCode.INSUFFICIENT_CAPACITY,
	JobErrorCode.DEADLINE_EXCEEDED,
]);

export const MACHINE_EXCLUDING_START_ERROR_CODES: ReadonlySet<JobErrorCode> =
	new Set([JobErrorCode.DEADLINE_EXCEEDED]);

export const TIMED_OUT_START_ATTEMPTS = 3;

export const RELOCATABLE_CREATE_SOURCES: ReadonlySet<WorkloadSourceKind> =
	new Set(['pod']);

export const RESTING_STATE_BY_DESIRED_STATE: Readonly<
	Partial<Record<WorkloadDesiredState, WorkloadState>>
> = {
	[WorkloadDesiredState.STARTED]: WorkloadState.STARTED,
	[WorkloadDesiredState.STOPPED]: WorkloadState.STOPPED,
};

export const PENDING_DESTROYABLE_STATES: ReadonlySet<WorkloadState> = new Set([
	WorkloadState.PENDING_BUILD,
	WorkloadState.BUILDING_SNAPSHOT,
	WorkloadState.PENDING_PLACEMENT,
	WorkloadState.STARTED,
	WorkloadState.STOPPED,
	WorkloadState.PAUSED,
]);

export const PLACEMENT_WAITING_STATES: readonly WorkloadState[] = [
	WorkloadState.PENDING_BUILD,
	WorkloadState.PENDING_PLACEMENT,
];

export const ATTACHMENT_RELEASING_STATES: ReadonlySet<WorkloadState> = new Set([
	WorkloadState.DESTROYED,
	WorkloadState.ARCHIVED,
]);

export const ERRORED_WORKLOAD_STATES: ReadonlySet<WorkloadState> = new Set([
	WorkloadState.ERROR,
	WorkloadState.BUILD_FAILED,
]);

export const SYNCHRONIZATION_TERMINAL_STATES: ReadonlySet<WorkloadState> =
	new Set([WorkloadState.DESTROYED, WorkloadState.BUILD_FAILED]);

export const ERROR_RECOVERY_TARGETS: ReadonlySet<WorkloadDesiredState> =
	new Set([WorkloadDesiredState.ARCHIVED, WorkloadDesiredState.DESTROYED]);

export const START_ORIGIN_DESIRED_STATES: ReadonlyMap<
	WorkloadState,
	WorkloadDesiredState
> = new Map([
	[WorkloadState.STOPPED, WorkloadDesiredState.STOPPED],
	[WorkloadState.ARCHIVED, WorkloadDesiredState.ARCHIVED],
	[WorkloadState.ARCHIVING, WorkloadDesiredState.ARCHIVED],
	[WorkloadState.PAUSED, WorkloadDesiredState.PAUSED],
]);

export const RESERVING_START_STATES: readonly WorkloadState[] = [
	WorkloadState.STOPPED,
	WorkloadState.ARCHIVING,
	WorkloadState.ARCHIVED,
];

export const ARCHIVABLE_STATES: readonly WorkloadState[] = [
	WorkloadState.ARCHIVING,
	WorkloadState.STOPPED,
	WorkloadState.ERROR,
];

export const ARCHIVE_ACTIONABLE_BACKUP_STATES: readonly BackupState[] = [
	BackupState.COMPLETED,
	BackupState.ERROR,
];

export const ARCHIVE_STRANDABLE_BACKUP_STATES: readonly BackupState[] = [
	BackupState.PENDING,
	BackupState.NONE,
];
