/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	MILLISECONDS_PER_HOUR,
	MILLISECONDS_PER_SECOND,
	SECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';
import { SnapshotState } from '../enums/snapshot-state.enum';

export const DEFAULT_SNAPSHOT_IMAGE_NAME = '';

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
	'Command that replaces the image ENTRYPOINT and CMD. When unset, sandboxes run the image ENTRYPOINT followed by its CMD. Standard input stays open, so an image that starts a shell or an interpreter keeps running. A sandbox stops when this command ends.';

export const SNAPSHOT_IMAGE_LOCK = {
	KEY_PREFIX: 'snapshot-image-',
	TTL_SECONDS: 30,
	WAIT_MILLISECONDS: 30 * MILLISECONDS_PER_SECOND,
} as const;

export const SNAPSHOT_STATE_CHECK_LOCK = {
	KEY: 'check-snapshot-state-worker-lock',
	TTL_SECONDS: 10 * SECONDS_PER_MINUTE,
} as const;

export const SNAPSHOT_TARGET_PRUNE_LOCK = {
	KEY: 'prune-machine-snapshot-targets-lock',
	TTL_SECONDS: 5 * SECONDS_PER_MINUTE,
} as const;

export const SNAPSHOT_CLEANUP_LOCK = {
	KEY: 'check-snapshot-cleanup-lock',
	TTL_SECONDS: 30,
} as const;

export const SNAPSHOT_DEACTIVATION_LOCK = {
	KEY: 'deactivate-old-snapshots-lock',
	TTL_SECONDS: 5 * SECONDS_PER_MINUTE,
} as const;
