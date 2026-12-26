/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	MILLISECONDS_PER_MINUTE,
	SECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';
import { CAPACITY_RETRY_ERROR_CODES } from '../../machine-job/constants/placement-retry.constants';
import { VolumeState } from '../enums/volume-state.enum';

export const VOLUME_FILESYSTEM = 'ext4';

export const REMOVED_VOLUME_STATES: readonly VolumeState[] = [
	VolumeState.PENDING_DELETE,
	VolumeState.DELETING,
	VolumeState.DELETED,
];

export const IDLE_VOLUME_STATES: readonly VolumeState[] = [
	VolumeState.READY,
	VolumeState.RELEASED,
	VolumeState.RESTORE_FAILED,
];

export const VOLUME_DELETION = {
	LOCK_KEY: 'process-pending-volume-deletions',
	LOCK_TTL_SECONDS: 30,
	RETRY_MINUTES: 15,
} as const;

export const STALE_VOLUME_COPY = {
	JOB: 'delete-stale-volume-copies',
	LOCK_TTL_SECONDS: SECONDS_PER_MINUTE,
	BATCH_SIZE: 50,
	RETRY_MINUTES: 15,
} as const;

export const LOST_VOLUME_JOB = {
	JOB: 'cancel-volume-jobs-of-lost-machines',
	LOCK_TTL_SECONDS: SECONDS_PER_MINUTE,
	BATCH_SIZE: 50,
} as const;

export const VOLUME_LIMITS = {
	MAXIMUM_PER_ORGANIZATION: 100,
} as const;

export const VOLUME_RESTORE_CAPACITY_RETRY = {
	ERROR_CODES: CAPACITY_RETRY_ERROR_CODES,
	DELAY_MILLISECONDS: MILLISECONDS_PER_MINUTE,
} as const;
