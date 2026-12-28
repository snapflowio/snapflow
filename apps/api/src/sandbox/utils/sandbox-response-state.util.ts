/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';
import { WorkloadState } from '../../workload/enums/workload-state.enum';
import type { Sandbox } from '../entities/sandbox.entity';

const TRANSITIONAL_RESPONSE_STATE: Partial<
	Record<WorkloadState, Partial<Record<WorkloadDesiredState, WorkloadState>>>
> = {
	[WorkloadState.STARTED]: {
		[WorkloadDesiredState.STOPPED]: WorkloadState.STOPPING,
		[WorkloadDesiredState.DESTROYED]: WorkloadState.DESTROYING,
	},
	[WorkloadState.STOPPED]: {
		[WorkloadDesiredState.STARTED]: WorkloadState.STARTING,
		[WorkloadDesiredState.DESTROYED]: WorkloadState.DESTROYING,
		[WorkloadDesiredState.ARCHIVED]: WorkloadState.ARCHIVING,
	},
	[WorkloadState.ARCHIVED]: {
		[WorkloadDesiredState.STARTED]: WorkloadState.RESTORING,
	},
	[WorkloadState.UNKNOWN]: {
		[WorkloadDesiredState.STARTED]: WorkloadState.CREATING,
	},
};

const RECOVERING_RESPONSE_STATE: Partial<
	Record<WorkloadDesiredState, WorkloadState>
> = {
	[WorkloadDesiredState.STARTED]: WorkloadState.STARTING,
	[WorkloadDesiredState.STOPPED]: WorkloadState.STOPPING,
};

export function sandboxResponseState({
	workload: { state, desiredState },
	recovering,
}: Sandbox): WorkloadState {
	const transitions = recovering
		? RECOVERING_RESPONSE_STATE
		: TRANSITIONAL_RESPONSE_STATE[state];
	return transitions?.[desiredState] ?? state;
}
