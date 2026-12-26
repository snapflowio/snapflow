/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityData } from '@mikro-orm/core';
import {
	type DesiredStateFields,
	resourcesChanged,
} from '../../machine/utils/desired-state/desired-state-change.util';
import { BackupState } from '../../volume/enums/backup-state.enum';
import { WorkloadEvents } from '../constants/workload-events.constants';
import type { Workload } from '../entities/workload.entity';
import { WorkloadDesiredState } from '../enums/workload-desired-state.enum';
import { WorkloadState } from '../enums/workload-state.enum';
import { WorkloadBackupCompletedEvent } from '../events/workload-backup-completed.event';
import { WorkloadDesiredStateUpdatedEvent } from '../events/workload-desired-state-updated.event';
import { WorkloadMachineUpdatedEvent } from '../events/workload-machine-updated.event';
import { WorkloadStateUpdatedEvent } from '../events/workload-state-updated.event';

type WorkloadConcurrencyGuard = Pick<
	Workload,
	| 'state'
	| 'desiredState'
	| 'pending'
	| 'organizationId'
	| 'machineId'
	| 'specGeneration'
	| 'backupState'
	| 'backupSnapshot'
>;

export type WorkloadSnapshot = WorkloadConcurrencyGuard & DesiredStateFields;

type WorkloadEventFields = Pick<
	Workload,
	'state' | 'desiredState' | 'machineId' | 'backupState'
>;

type PlacementFields = Pick<
	Workload,
	'cpu' | 'cpuClass' | 'mem' | 'disk' | 'gpu' | 'desiredState'
>;

const WORKLOAD_STATES: ReadonlySet<unknown> = new Set(
	Object.values(WorkloadState)
);
const BACKUP_STATES: ReadonlySet<unknown> = new Set(Object.values(BackupState));
const WORKLOAD_DESIRED_STATES: ReadonlySet<unknown> = new Set(
	Object.values(WorkloadDesiredState)
);

export function persistedConcurrencyGuard(
	workload: Workload,
	persisted: EntityData<Workload> | undefined
): WorkloadConcurrencyGuard {
	const guard: WorkloadConcurrencyGuard = {
		state: workload.state,
		desiredState: workload.desiredState,
		pending: workload.pending,
		organizationId: workload.organizationId,
		machineId: workload.machineId,
		specGeneration: workload.specGeneration,
		backupState: workload.backupState,
		backupSnapshot: workload.backupSnapshot,
	};
	if (!persisted) return guard;
	const {
		state,
		desiredState,
		pending,
		organizationId,
		machineId,
		specGeneration,
		backupState,
		backupSnapshot,
	} = persisted;
	return {
		state: isWorkloadState(state) ? state : guard.state,
		desiredState: isWorkloadDesiredState(desiredState)
			? desiredState
			: guard.desiredState,
		pending: typeof pending === 'boolean' ? pending : guard.pending,
		organizationId:
			typeof organizationId === 'string'
				? organizationId
				: guard.organizationId,
		machineId:
			typeof machineId === 'string' || machineId === null
				? machineId
				: guard.machineId,
		specGeneration:
			typeof specGeneration === 'number'
				? specGeneration
				: guard.specGeneration,
		backupState: isBackupState(backupState) ? backupState : guard.backupState,
		backupSnapshot:
			typeof backupSnapshot === 'string' || backupSnapshot === null
				? backupSnapshot
				: guard.backupSnapshot,
	};
}

export function placementSynchronizationOptions(
	previous: PlacementFields,
	current: PlacementFields
) {
	return {
		replacePlacement: resourcesChanged(previous, current),
		renewBillingAuthorization:
			previous.desiredState !== WorkloadDesiredState.STARTED &&
			current.desiredState === WorkloadDesiredState.STARTED,
	};
}

export function workloadUpdateEvents(
	updatedWorkload: Workload,
	previousWorkload: WorkloadEventFields
): [string, object][] {
	const events: [string, object][] = [];
	if (previousWorkload.state !== updatedWorkload.state) {
		events.push([
			WorkloadEvents.STATE_UPDATED,
			new WorkloadStateUpdatedEvent(
				updatedWorkload,
				previousWorkload.state,
				updatedWorkload.state
			),
		]);
	}
	if (previousWorkload.desiredState !== updatedWorkload.desiredState) {
		events.push([
			WorkloadEvents.DESIRED_STATE_UPDATED,
			new WorkloadDesiredStateUpdatedEvent(
				updatedWorkload,
				previousWorkload.desiredState,
				updatedWorkload.desiredState
			),
		]);
	}
	if (
		previousWorkload.backupState !== BackupState.COMPLETED &&
		updatedWorkload.backupState === BackupState.COMPLETED
	) {
		events.push([
			WorkloadEvents.BACKUP_COMPLETED,
			new WorkloadBackupCompletedEvent(updatedWorkload),
		]);
	}
	if (previousWorkload.machineId !== updatedWorkload.machineId) {
		events.push([
			WorkloadEvents.MACHINE_UPDATED,
			new WorkloadMachineUpdatedEvent(
				updatedWorkload,
				previousWorkload.machineId ?? null,
				updatedWorkload.machineId ?? null
			),
		]);
	}
	return events;
}

function isWorkloadState(value: unknown): value is WorkloadState {
	return WORKLOAD_STATES.has(value);
}

function isBackupState(value: unknown): value is BackupState {
	return BACKUP_STATES.has(value);
}

function isWorkloadDesiredState(value: unknown): value is WorkloadDesiredState {
	return WORKLOAD_DESIRED_STATES.has(value);
}
