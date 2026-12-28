/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	BYTES_PER_KIB,
	BYTES_PER_MIB,
} from '@snapflow/schemas/common/constants/byte.constants';
import {
	MILLISECONDS_PER_HOUR,
	MILLISECONDS_PER_MINUTE,
	MILLISECONDS_PER_SECOND,
	SECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';

export const VOLUME_BACKUP = {
	DATA_KEY_BYTES: 32,
	FAILED_REASON:
		'The machine could not store the backup. Snapflow tries again on its own.',
	CAPACITY_REASON:
		'The machine does not have enough free disk space to take this backup. Free up space on the machine; Snapflow tries again automatically.',
	DETACHED_REASON: 'The volume was detached before the backup finished',
	YIELDED_REASON:
		'A sandbox or service needed the volume before the backup finished',
	ORPHANED_REASON:
		'The backup did not finish. Snapflow tries again on its own.',
	NOT_STORED_REASON:
		'The machine reported the backup as finished, but its files are not in storage',
	DISK_SIZE_REASON:
		'The machine reported a disk size that does not match the volume',
	OVERSIZED_REASON:
		'The stored backup is larger than a backup of this volume can be',
	RETIRED_REASON: 'The backup was removed',
	FULL_CHAIN_DEPTH: 0,
	MAX_CHAIN_DEPTH: 32,
} as const;

export const VOLUME_BACKUP_FORMAT = {
	BLOCK_BYTES: 4 * BYTES_PER_MIB,
	SEALED_BLOCK_OVERHEAD_BYTES: 64 * BYTES_PER_KIB,
	MANIFEST_ENVELOPE_BYTES: 64 * BYTES_PER_KIB,
	MANIFEST_ENTRY_BYTES: 256,
} as const;

export const VOLUME_CHECKPOINT_POLL_MILLISECONDS = 2 * MILLISECONDS_PER_SECOND;

export const VOLUME_BACKUP_RETRY = {
	BASE_DELAY_MILLISECONDS: 5 * MILLISECONDS_PER_MINUTE,
	MAXIMUM_DELAY_MILLISECONDS: 2 * MILLISECONDS_PER_HOUR,
} as const;

export const VOLUME_BACKUP_OBJECT = {
	PREFIX: 'volume-backups',
	PACK_EXTENSION: 'pack',
	MANIFEST_EXTENSION: 'manifest',
} as const;

export const VOLUME_BACKUP_RETENTION = {
	RETAINED_COMPLETED_BACKUPS: 3,
	VOLUME_BATCH_SIZE: 50,
	SEAL_BATCH_SIZE: 100,
	LOCK_TTL_SECONDS: 5 * SECONDS_PER_MINUTE,
} as const;

export const VOLUME_BACKUP_SCHEDULE = {
	VOLUME_BATCH_SIZE: 100,
	LOCK_TTL_SECONDS: SECONDS_PER_MINUTE,
} as const;

export const VOLUME_RETIREMENT_BACKUP = {
	VOLUME_BATCH_SIZE: 50,
	LOCK_TTL_SECONDS: SECONDS_PER_MINUTE,
	RETRY_MINUTES: 15,
	DEADLINE_DAYS: 7,
} as const;

export const DETACHED_VOLUME_BACKUP = { DELAY_MINUTES: 15 } as const;

export const VOLUME_BACKUP_ALERT = {
	FAILING_DAYS: 1,
	REMINDER_DAYS: 7,
	BATCH_SIZE: 50,
	LOCK_TTL_SECONDS: SECONDS_PER_MINUTE,
	BACKUP_NAME: 'Automatic backup',
	SERVICE_TAB: 'storage',
	SUBJECT_TYPE: 'volume',
	NO_ENVIRONMENT: 'None',
} as const;

export const VolumeBackupJobName = {
	ALERT: 'alert-failing-volume-backups',
	SCHEDULE_RUNNING: 'schedule-running-volume-backups',
	PRUNE: 'prune-volume-backups',
	BACK_UP_RETIRING: 'back-up-retiring-machine-volumes',
} as const;
