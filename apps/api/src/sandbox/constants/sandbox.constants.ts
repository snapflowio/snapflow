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
	MINUTES_PER_DAY,
} from '@snapflow/schemas/common/constants/time.constants';
import { ARCHIVE_AFTER_STOPPED_DAYS } from '@snapflow/schemas/settings/constants/settings.constants';

export const SANDBOX_OS_USER_EXAMPLE = 'snapflow';
export const SANDBOX_OS_USER_DESCRIPTION =
	'OS user that runs the entrypoint, toolbox commands, sessions, terminals, SSH, the desktop and files created through the toolbox';
export const CREATE_SANDBOX_OS_USER_DESCRIPTION = `${SANDBOX_OS_USER_DESCRIPTION}. Defaults to the image USER, or root when the image sets none`;
export const SANDBOX_IMAGE_OS_USER_DESCRIPTION = `${SANDBOX_OS_USER_DESCRIPTION}. Unset when the sandbox runs as the image USER, or root when the image sets none`;

export const DEFAULT_SANDBOX_CPU = 2;
export const DEFAULT_SANDBOX_GPU = 0;
export const DEFAULT_SANDBOX_MEMORY_GIB = 4;
export const DEFAULT_SANDBOX_DISK_GIB = 10;
export const DEFAULT_SANDBOX_STOP_INTERVAL_MINUTES = 15;

export const MACHINE_UNAVAILABLE_GRACE_MINUTES = 10;
export const ARCHIVE_AFTER_MACHINE_OFFLINE_MINUTES = 60;
export const START_WAIT_MINUTES = 60;
export const MACHINE_UNAVAILABLE_GRACE_MILLISECONDS =
	MACHINE_UNAVAILABLE_GRACE_MINUTES * MILLISECONDS_PER_MINUTE;
export const MAXIMUM_ARCHIVE_INTERVAL_MINUTES =
	ARCHIVE_AFTER_STOPPED_DAYS.MAXIMUM * MINUTES_PER_DAY;
export const DEFAULT_SANDBOX_DELETE_INTERVAL_MINUTES = -1;
export const EXAMPLE_SANDBOX_ARCHIVE_INTERVAL_MINUTES = 7 * 24 * 60;
export const EXAMPLE_SANDBOX_AUTO_INTERVAL_MINUTES = 30;
export const SOFT_DELETED_SANDBOX_NAME_PREFIX = 'DESTROYED_';

export const DEFAULT_SNAPSHOT_IMAGE_NAME = '';

export const RESERVED_LABEL_PREFIX = 'snapflow.io/';

export const SANDBOX_WORKER_LIMITS = {
	snapshotBatchSize: 100,
	lifecycleBatchSize: 100,
	readyMachineBatchSize: 100,
	machineHealthBatchSize: 100,
	drainingMachineBatchSize: 10,
	drainingSandboxBatchSize: 100,
	stateSyncPerMachineBatchSize: 50,
	unassignedStateSyncBatchSize: 250,
	archivedCompletionBatchSize: 200,
	backupPendingBatchSize: 250,
	backupInProgressBatchSize: 200,
	backupRetryBatchSize: 100,
	destroyedBackupRepositoryBatchSize: 50,
	erroredDrainingBackupBatchSize: 100,
	stopStateBackupBatchSize: 100,
	volumeDeletionBatchSize: 100,
	machineDecommissionBatchSize: 100,
	linkedFollowerBatchSize: 100,
} as const;

export const PAUSE_WITH_MANAGED_SECRETS_UNSUPPORTED =
	'Sandboxes with managed secrets cannot be paused; stop the sandbox instead';

export const SANDBOX_ENV_LIMITS = {
	maxEntries: 256,
	maxKeyLength: 256,
	keyPattern: /^[^=\0]+$/,
	maxValueLength: 32_768,
} as const;

export const SANDBOX_LABEL_LIMITS = {
	maxEntries: 64,
	maxKeyLength: 256,
	keyPattern: /^[^\p{Cc}]+$/u,
	maxValueLength: 1_024,
} as const;
