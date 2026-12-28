/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MILLISECONDS_PER_MINUTE } from '@snapflow/schemas/common/constants/time.constants';
import { WorkloadOwnerKind } from '../enums/workload-owner-kind.enum';

export const SERVICE_OWNER_KINDS: readonly WorkloadOwnerKind[] = [
	WorkloadOwnerKind.SERVICE,
	WorkloadOwnerKind.PREVIEW,
];

export const MACHINE_UNAVAILABLE_GRACE_MINUTES = 10;
export const ARCHIVE_AFTER_MACHINE_OFFLINE_MINUTES = 60;
export const START_WAIT_MINUTES = 60;
export const MACHINE_UNAVAILABLE_GRACE_MILLISECONDS =
	MACHINE_UNAVAILABLE_GRACE_MINUTES * MILLISECONDS_PER_MINUTE;

export const WORKLOAD_WORKER_LIMITS = {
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
} as const;

export const PAUSE_WITH_MANAGED_SECRETS_UNSUPPORTED =
	'Sandboxes with managed secrets cannot be paused; stop the sandbox instead';

export const WORKLOAD_ENV_LIMITS = {
	maxEntries: 256,
	maxKeyLength: 256,
	keyPattern: /^[^=\0]+$/,
	maxValueLength: 32_768,
} as const;

export const LIFECYCLE_WORKER_LOCK_TTL_SECONDS = 60;

export const ARCHIVED_STATE_SYNC_LOCK_TTL_SECONDS = 30;

export const UNAVAILABLE_MACHINE_SYNC = {
	JOB: 'sync-pending-on-unavailable-machines',
	LOCK_TTL_SECONDS: 60,
} as const;

export const ACTIVITY_FLUSH_LOCK = {
	KEY: 'flush-activity-to-db-lock',
	TTL_SECONDS: 30,
} as const;
