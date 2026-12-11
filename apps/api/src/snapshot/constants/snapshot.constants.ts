/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MILLISECONDS_PER_HOUR } from '@snapflow/schemas/common/constants/time.constants';
import { SnapshotState } from '../enums/snapshot-state.enum';

const PLACEMENT_TIMEOUT_HOURS = 6;
export const PLACEMENT_TIMEOUT_MS =
	PLACEMENT_TIMEOUT_HOURS * MILLISECONDS_PER_HOUR;

export const SNAPSHOT_GPU_LIMITS = {
	MAXIMUM_GPUS: 1,
	GPU_TYPE_PREFERENCES: 1,
} as const;

export const SNAPSHOT_PUBLISHING_STATES: readonly SnapshotState[] = [
	SnapshotState.PULLING,
	SnapshotState.BUILDING,
];

export const SNAPSHOT_CREATING_STATES: readonly SnapshotState[] = [
	SnapshotState.PENDING,
	...SNAPSHOT_PUBLISHING_STATES,
];

export const SNAPSHOT_REMOVABLE_STATES: readonly SnapshotState[] =
	Object.values(SnapshotState).filter(
		(state) => state !== SnapshotState.REMOVING
	);

export const SNAPSHOT_DEACTIVATABLE_STATES: readonly SnapshotState[] =
	SNAPSHOT_REMOVABLE_STATES.filter(
		(state) =>
			state !== SnapshotState.CAPTURING &&
			!SNAPSHOT_CREATING_STATES.includes(state)
	);

export const SNAPSHOT_ENTRYPOINT_DESCRIPTION =
	'Command that replaces the image ENTRYPOINT and CMD. When unset, sandboxes run the image ENTRYPOINT followed by its CMD.';
