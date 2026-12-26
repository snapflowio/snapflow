/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { CronExpression } from '@nestjs/schedule';
import { DATABASE_IMPORT_MAXIMUM_BYTES } from '@snapflow/schemas/backup/constants/backup.constants';

export const SERVICE_BACKUP_DISPATCH_JOB = 'dispatch-service-backups';
export const SERVICE_BACKUP_MAINTENANCE_JOB = 'maintain-service-backups';

export const SERVICE_BACKUP_APP_NAME_BASE = 'backup';

export const SERVICE_BACKUP_TITLE = {
	BACKUP: (databaseName: string) => `Backup of ${databaseName}`,
	RESTORE: (databaseName: string) => `Restore into ${databaseName}`,
	IMPORT: (databaseName: string) => `Import into ${databaseName}`,
} as const;

export const DATABASE_UNCHANGED_NOTE = 'The database was not changed.';

export const DATABASE_PARTLY_RESTORED_NOTE =
	'The database may be partly restored. Restore again before you use it.';

export const DATABASE_NOT_EMPTY_EXIT = 3;

export const DATABASE_IMPORT_KEY_PREFIX = 'database-imports/';
export const DATABASE_IMPORT_SWEEP_JOB = 'sweep-database-imports';
export const DATABASE_IMPORT_SWEEP_EXPRESSION = CronExpression.EVERY_HOUR;
export const DATABASE_IMPORT_RETENTION_DAYS = 1;
export const DATABASE_IMPORT_ORGANIZATION_MAXIMUM_BYTES =
	4 * DATABASE_IMPORT_MAXIMUM_BYTES;

export const DUMP_HEADER_MAXIMUM_BYTES = 80 * 1_024 * 1_024;
