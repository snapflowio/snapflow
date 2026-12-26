/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { WorkloadDesiredState } from '../../enums/workload-desired-state.enum';
import { WorkloadState } from '../../enums/workload-state.enum';
import type { WorkloadStateFields } from '../../types/workload-state-fields.types';

const states = (...values: WorkloadState[]): ReadonlySet<WorkloadState> =>
	new Set(values);

const VALID_STATES_BY_DESIRED_STATE = {
	[WorkloadDesiredState.STARTED]: states(
		WorkloadState.STARTED,
		WorkloadState.STOPPED,
		WorkloadState.STARTING,
		WorkloadState.ARCHIVED,
		WorkloadState.CREATING,
		WorkloadState.UNKNOWN,
		WorkloadState.RESTORING,
		WorkloadState.PENDING_BUILD,
		WorkloadState.PENDING_PLACEMENT,
		WorkloadState.BUILDING_SNAPSHOT,
		WorkloadState.ARCHIVING,
		WorkloadState.ERROR,
		WorkloadState.BUILD_FAILED,
		WorkloadState.RESIZING,
		WorkloadState.SNAPSHOTTING,
		WorkloadState.FORKING,
		WorkloadState.PAUSED,
		WorkloadState.RESUMING,
		WorkloadState.MACHINE_UNAVAILABLE
	),
	[WorkloadDesiredState.STOPPED]: states(
		WorkloadState.STARTED,
		WorkloadState.PENDING_PLACEMENT,
		WorkloadState.STOPPING,
		WorkloadState.STOPPED,
		WorkloadState.ERROR,
		WorkloadState.BUILD_FAILED,
		WorkloadState.RESIZING,
		WorkloadState.SNAPSHOTTING,
		WorkloadState.FORKING,
		WorkloadState.PAUSED,
		WorkloadState.PAUSING,
		WorkloadState.RESTORING
	),
	[WorkloadDesiredState.ARCHIVED]: states(
		WorkloadState.ARCHIVED,
		WorkloadState.ARCHIVING,
		WorkloadState.STOPPED,
		WorkloadState.ERROR,
		WorkloadState.BUILD_FAILED
	),
	[WorkloadDesiredState.DESTROYED]: states(
		WorkloadState.DESTROYED,
		WorkloadState.DESTROYING,
		WorkloadState.STOPPED,
		WorkloadState.STARTED,
		WorkloadState.ARCHIVED,
		WorkloadState.ERROR,
		WorkloadState.BUILD_FAILED,
		WorkloadState.ARCHIVING,
		WorkloadState.PENDING_BUILD,
		WorkloadState.PENDING_PLACEMENT,
		WorkloadState.PAUSED,
		WorkloadState.MACHINE_UNAVAILABLE
	),
	[WorkloadDesiredState.PAUSED]: states(
		WorkloadState.STARTED,
		WorkloadState.PAUSING,
		WorkloadState.PAUSED,
		WorkloadState.ERROR
	),
} as const satisfies Record<WorkloadDesiredState, ReadonlySet<WorkloadState>>;

function workloadDesiredStateAcceptsState(
	desiredState: WorkloadDesiredState,
	state: WorkloadState
): boolean {
	return VALID_STATES_BY_DESIRED_STATE[desiredState].has(state);
}

export function assertWorkloadDesiredStateAcceptsState(
	workload: Pick<WorkloadStateFields, 'id' | 'desiredState' | 'state'>
): void {
	if (
		!workloadDesiredStateAcceptsState(workload.desiredState, workload.state)
	) {
		throw new Error(
			`Workload ${workload.id} cannot reconcile desired state ${workload.desiredState} from state ${workload.state}`
		);
	}
}
