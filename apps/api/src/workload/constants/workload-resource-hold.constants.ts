/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { WorkloadState } from '../enums/workload-state.enum';

export const WorkloadResourceHold = {
	COMPUTE: 'compute',
	COMPUTE_WHEN_STARTED: 'compute_when_started',
	DISK: 'disk',
	NONE: 'none',
} as const;

export type WorkloadResourceHold =
	(typeof WorkloadResourceHold)[keyof typeof WorkloadResourceHold];

export type WorkloadHoldMap = Readonly<
	Record<WorkloadState, WorkloadResourceHold>
>;

export const WORKLOAD_CAPACITY_HOLD = {
	[WorkloadState.UNKNOWN]: WorkloadResourceHold.COMPUTE,
	[WorkloadState.PENDING_BUILD]: WorkloadResourceHold.COMPUTE,
	[WorkloadState.PENDING_PLACEMENT]: WorkloadResourceHold.COMPUTE,
	[WorkloadState.BUILDING_SNAPSHOT]: WorkloadResourceHold.COMPUTE,
	[WorkloadState.CREATING]: WorkloadResourceHold.COMPUTE,
	[WorkloadState.STARTING]: WorkloadResourceHold.COMPUTE,
	[WorkloadState.STARTED]: WorkloadResourceHold.COMPUTE,
	[WorkloadState.STOPPING]: WorkloadResourceHold.COMPUTE,
	[WorkloadState.PAUSING]: WorkloadResourceHold.COMPUTE,
	[WorkloadState.RESUMING]: WorkloadResourceHold.COMPUTE,
	[WorkloadState.RESTORING]: WorkloadResourceHold.COMPUTE_WHEN_STARTED,
	[WorkloadState.RESIZING]: WorkloadResourceHold.COMPUTE_WHEN_STARTED,
	[WorkloadState.SNAPSHOTTING]: WorkloadResourceHold.COMPUTE_WHEN_STARTED,
	[WorkloadState.FORKING]: WorkloadResourceHold.COMPUTE_WHEN_STARTED,
	[WorkloadState.STOPPED]: WorkloadResourceHold.DISK,
	[WorkloadState.PAUSED]: WorkloadResourceHold.DISK,
	[WorkloadState.ARCHIVING]: WorkloadResourceHold.DISK,
	[WorkloadState.ERROR]: WorkloadResourceHold.DISK,
	[WorkloadState.MACHINE_UNAVAILABLE]: WorkloadResourceHold.NONE,
	[WorkloadState.BUILD_FAILED]: WorkloadResourceHold.NONE,
	[WorkloadState.ARCHIVED]: WorkloadResourceHold.NONE,
	[WorkloadState.DESTROYING]: WorkloadResourceHold.NONE,
	[WorkloadState.DESTROYED]: WorkloadResourceHold.NONE,
} as const satisfies WorkloadHoldMap;

export const WORKLOAD_BILLING_HOLD = {
	[WorkloadState.UNKNOWN]: WorkloadResourceHold.NONE,
	[WorkloadState.PENDING_BUILD]: WorkloadResourceHold.NONE,
	[WorkloadState.PENDING_PLACEMENT]: WorkloadResourceHold.NONE,
	[WorkloadState.BUILDING_SNAPSHOT]: WorkloadResourceHold.NONE,
	[WorkloadState.CREATING]: WorkloadResourceHold.DISK,
	[WorkloadState.RESTORING]: WorkloadResourceHold.NONE,
	[WorkloadState.STARTING]: WorkloadResourceHold.DISK,
	[WorkloadState.RESUMING]: WorkloadResourceHold.DISK,
	[WorkloadState.STARTED]: WorkloadResourceHold.COMPUTE,
	[WorkloadState.FORKING]: WorkloadResourceHold.COMPUTE_WHEN_STARTED,
	[WorkloadState.SNAPSHOTTING]: WorkloadResourceHold.COMPUTE_WHEN_STARTED,
	[WorkloadState.RESIZING]: WorkloadResourceHold.COMPUTE_WHEN_STARTED,
	[WorkloadState.STOPPING]: WorkloadResourceHold.DISK,
	[WorkloadState.PAUSING]: WorkloadResourceHold.DISK,
	[WorkloadState.STOPPED]: WorkloadResourceHold.DISK,
	[WorkloadState.PAUSED]: WorkloadResourceHold.DISK,
	[WorkloadState.ARCHIVING]: WorkloadResourceHold.DISK,
	[WorkloadState.ERROR]: WorkloadResourceHold.NONE,
	[WorkloadState.MACHINE_UNAVAILABLE]: WorkloadResourceHold.NONE,
	[WorkloadState.BUILD_FAILED]: WorkloadResourceHold.NONE,
	[WorkloadState.ARCHIVED]: WorkloadResourceHold.NONE,
	[WorkloadState.DESTROYING]: WorkloadResourceHold.NONE,
	[WorkloadState.DESTROYED]: WorkloadResourceHold.NONE,
} as const satisfies WorkloadHoldMap;
