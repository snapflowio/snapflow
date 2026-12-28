/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { CronExpression } from '@nestjs/schedule';
import {
	SECONDS_PER_DAY,
	SECONDS_PER_HOUR,
	SECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';
import { DeploymentKind } from '@snapflow/schemas/deployment/enums/deployment-kind.enum';
import { RESTORE_DEPLOYMENT_KINDS } from '../../deployment/constants/deployment.constants';
import { OBJECT_MULTIPART } from '../../object-storage/constants/object-storage.constants';

export const BACKUP_CATCH_UP_SECONDS = SECONDS_PER_DAY;

export const BACKUP_COMMAND_TIMEOUT_SECONDS = SECONDS_PER_DAY;

export const BACKUP_RUNS_LIST_LIMIT = 100;

export const BACKUP_FILES_LIST_LIMIT = 100;

export const BACKUP_MAINTENANCE_BATCH_SIZE = 100;

export const BACKUP_FILE_DELETIONS_CONCURRENCY = 10;

export const BACKUP_PRUNE_RETRY_SECONDS = SECONDS_PER_HOUR;

export const BACKUP_MAINTENANCE_EXPRESSION = CronExpression.EVERY_MINUTE;

export const BACKUP_PURGE_JOB = 'purge-backup-files';

export const BACKUP_PURGE = {
	MAXIMUM_ATTEMPTS: 12,
	FIRST_RETRY_SECONDS: SECONDS_PER_MINUTE,
	MAXIMUM_RETRY_SECONDS: 6 * SECONDS_PER_HOUR,
} as const;

export const BACKUP_MINIMUM_UPLOAD_LIMIT_BYTES =
	OBJECT_MULTIPART.MAXIMUM_PARTS * OBJECT_MULTIPART.MINIMUM_PART_BYTES;

export const BACKUP_UPLOAD_LIMIT_FACTOR = 2;

export const DATA_OPERATION_KINDS = [
	DeploymentKind.BACKUP,
	DeploymentKind.VOLUME_ARCHIVE,
	...RESTORE_DEPLOYMENT_KINDS,
] as const;

export const BACKUP_FILE_KIND = {
	DATABASE: 'database',
	VOLUME: 'volume',
} as const;

export type BackupFileKind =
	(typeof BACKUP_FILE_KIND)[keyof typeof BACKUP_FILE_KIND];

export const BACKUP_FILE_METADATA = {
	KIND: 'snapflow-kind',
	ENGINE: 'snapflow-engine',
	VERSION: 'snapflow-version',
} as const;

export const BACKUP_REASON = {
	MISSED:
		'Skipped: this run was due while Snapflow was unavailable for more than a day. The backup continues at its next time.',
	NOT_RUNNING: 'Skipped: the service was not running.',
	BACKUP_DELETED: 'The backup of this run was deleted',
	SERVICE_DELETED: 'The service of this run was deleted',
} as const;
