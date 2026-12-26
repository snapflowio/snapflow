/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { PlacementLocality } from '../../workload/enums/placement-locality.enum';
import { WorkloadRuntimeState } from '../../workload/enums/workload-runtime-state.enum';
import { WorkloadState } from '../../workload/enums/workload-state.enum';

export const COMPUTE_HOLDING_RUNTIME_STATES: readonly WorkloadRuntimeState[] = [
	WorkloadRuntimeState.CREATING,
	WorkloadRuntimeState.STARTED,
];

export const SANDBOX_STATES_CONVERGING: readonly WorkloadState[] = [
	WorkloadState.CREATING,
	WorkloadState.RESTORING,
	WorkloadState.STARTING,
	WorkloadState.RESUMING,
	WorkloadState.BUILDING_SNAPSHOT,
	WorkloadState.UNKNOWN,
];

export const SLOW_START_INITIAL_WINDOW = 1;

export const PLACEMENT_LOCALITY_ORDER: readonly PlacementLocality[] = [
	PlacementLocality.PREPARED,
	PlacementLocality.PRESENT,
	PlacementLocality.REMOTE,
];
