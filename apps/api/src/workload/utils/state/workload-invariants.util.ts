/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { BackupState } from '../../../volume/enums/backup-state.enum';
import { isApiRecoverableError } from '../../constants/errors-for-recovery.constants';
import { WorkloadDesiredState } from '../../enums/workload-desired-state.enum';
import { WorkloadState } from '../../enums/workload-state.enum';
import type {
	WorkloadInvariantChanges,
	WorkloadStateFields,
} from '../../types/workload-state-fields.types';
import { awaitsAutomaticRestart } from './automatic-restart.util';

type WorkloadInvariantInput = Pick<
	WorkloadStateFields,
	| 'backupRegistryId'
	| 'backupSnapshot'
	| 'backupState'
	| 'desiredState'
	| 'errorReason'
	| 'fundsStoppedAt'
	| 'pending'
	| 'machineId'
	| 'requestedResources'
	| 'runtimeLifecycle'
	| 'state'
	| 'stopRequest'
	| 'terminationReason'
>;

const RELEASED_RUNTIME_INTENT = {
	runtimeLifecycle: null,
	runtimeSpec: null,
	runtimeSpecDigest: null,
	runtimeDirectives: null,
	runtimeRegistries: null,
} as const satisfies WorkloadInvariantChanges;

export const DESTROYED_WORKLOAD_FIELDS = {
	...RELEASED_RUNTIME_INTENT,
	machineId: null,
	backupState: BackupState.NONE,
	env: {},
	encryptedSecretEnv: null,
} as const satisfies WorkloadInvariantChanges;

const RESTING_UNLESS_DESTROYED_STATES: ReadonlySet<WorkloadState> = new Set([
	WorkloadState.ERROR,
	WorkloadState.MACHINE_UNAVAILABLE,
]);

function settlesWithoutReconciliation(
	workload: WorkloadInvariantInput
): boolean {
	return (
		(RESTING_UNLESS_DESTROYED_STATES.has(workload.state) &&
			workload.desiredState !== WorkloadDesiredState.DESTROYED) ||
		workload.state === WorkloadState.BUILD_FAILED ||
		workload.desiredState === WorkloadDesiredState.ARCHIVED ||
		awaitsAutomaticRestart(workload)
	);
}

function pendingChange(workload: WorkloadInvariantInput): boolean | undefined {
	if (settlesWithoutReconciliation(workload)) {
		return false;
	}
	const synchronized = String(workload.state) === String(workload.desiredState);
	if (!workload.pending && !synchronized) {
		return true;
	}
	if (workload.pending && synchronized) {
		return false;
	}
	return undefined;
}

function restartsWhenFunded({
	state,
	desiredState,
}: WorkloadInvariantInput): boolean {
	return (
		state !== WorkloadState.ERROR &&
		desiredState !== WorkloadDesiredState.DESTROYED
	);
}

export function hasRecoverableBackup(
	workload: Pick<
		WorkloadInvariantInput,
		| 'state'
		| 'backupState'
		| 'backupSnapshot'
		| 'backupRegistryId'
		| 'machineId'
		| 'errorReason'
	>
): boolean {
	return (
		workload.state === WorkloadState.ERROR &&
		workload.backupState === BackupState.COMPLETED &&
		Boolean(workload.backupSnapshot) &&
		Boolean(workload.backupRegistryId) &&
		(workload.machineId === null || isApiRecoverableError(workload.errorReason))
	);
}

export function getWorkloadInvariantChanges(
	workload: WorkloadInvariantInput
): WorkloadInvariantChanges {
	const changes: WorkloadInvariantChanges = {};
	const pending = pendingChange(workload);
	if (pending !== undefined) {
		changes.pending = pending;
	}
	if (
		workload.state === WorkloadState.DESTROYED ||
		workload.state === WorkloadState.ARCHIVED
	) {
		changes.machineId = null;
	}
	if (workload.state === WorkloadState.DESTROYED) {
		Object.assign(changes, DESTROYED_WORKLOAD_FIELDS);
	}
	const machineId =
		changes.machineId === undefined ? workload.machineId : changes.machineId;
	if (machineId === null && workload.runtimeLifecycle !== null) {
		Object.assign(changes, RELEASED_RUNTIME_INTENT);
	}
	if (workload.fundsStoppedAt && !restartsWhenFunded(workload)) {
		changes.fundsStoppedAt = null;
	}
	if (
		workload.requestedResources &&
		workload.state !== WorkloadState.RESIZING
	) {
		changes.requestedResources = null;
	}
	if (
		workload.stopRequest &&
		workload.desiredState === WorkloadDesiredState.STARTED
	) {
		changes.stopRequest = null;
	}
	if (hasRecoverableBackup(workload)) {
		changes.recoverable = true;
	}
	return changes;
}
