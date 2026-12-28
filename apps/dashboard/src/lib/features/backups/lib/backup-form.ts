/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	BACKUP_LIMITS,
	DEFAULT_BACKUP_PREFIX,
} from '@snapflow/schemas/backup/constants/backup.constants';
import {
	backupCustomNameField,
	backupDatabaseNameField,
	backupNameField,
	backupPrefixField,
	backupVolumeNameField,
} from '@snapflow/schemas/backup/schemas/backup-fields.schema';
import { DEFAULT_TIME_ZONE } from '@snapflow/schemas/common/constants/cron.constants';
import {
	cronExpressionField,
	timeZoneField,
} from '@snapflow/schemas/common/fields/cron.field';
import * as z from 'zod';
import { BackupKind, type RecurringBackup } from '#lib/api/backups.ts';
import { toOptionalNumber, wholeNumberText } from '#lib/utils/format.ts';
import {
	type DatabaseConnection,
	databaseConnectionField,
} from './database-connection.ts';

const DESTINATION_REQUIRED_MESSAGE = 'Choose a destination';
const DAILY_CRON = '0 0 * * *';

function optionalLimitText(maximum: number) {
	return wholeNumberText({
		minimum: 1,
		maximum,
		optional: true,
		message: `Enter a whole number between 1 and ${maximum}, or leave it empty`,
	});
}

const SOURCE_FIELDS = {
	[BackupKind.Database]: {
		name: backupCustomNameField,
		source: backupDatabaseNameField,
	},
	[BackupKind.Volume]: { name: backupNameField, source: backupVolumeNameField },
} as const;

export function backupFormSchema(kind: BackupKind) {
	return z.object({
		...SOURCE_FIELDS[kind],
		connection: databaseConnectionField,
		destinationId: z.string().min(1, DESTINATION_REQUIRED_MESSAGE),
		cronExpression: cronExpressionField,
		timezone: timeZoneField,
		prefix: backupPrefixField,
		keepLatestCount: optionalLimitText(BACKUP_LIMITS.MAXIMUM_KEEP_LATEST),
		maximumAgeDays: optionalLimitText(BACKUP_LIMITS.MAXIMUM_AGE_DAYS),
		maximumTotalSizeGiB: optionalLimitText(
			BACKUP_LIMITS.MAXIMUM_TOTAL_SIZE_GIB
		),
		missingAlertDays: optionalLimitText(BACKUP_LIMITS.MAXIMUM_ALERT_DAYS),
		turnOff: z.boolean(),
		enabled: z.boolean(),
	});
}

export type BackupFormValues = z.input<ReturnType<typeof backupFormSchema>>;

interface BackupFormDefaults {
	backup: RecurringBackup | null;
	name: string;
	source: string;
	connection?: DatabaseConnection | null;
	turnOff: boolean;
	destinationId: string;
}

export function backupFormValues({
	backup,
	name,
	source,
	connection = null,
	turnOff,
	destinationId,
}: BackupFormDefaults): BackupFormValues {
	return {
		name,
		source,
		connection,
		turnOff,
		destinationId: backup?.destinationId ?? destinationId,
		cronExpression: backup?.cronExpression ?? DAILY_CRON,
		timezone: backup?.timezone ?? DEFAULT_TIME_ZONE,
		prefix: backup?.prefix ?? DEFAULT_BACKUP_PREFIX,
		keepLatestCount: backup?.keepLatestCount?.toString() ?? '',
		maximumAgeDays: backup?.maximumAgeDays?.toString() ?? '',
		maximumTotalSizeGiB: backup?.maximumTotalSizeGiB?.toString() ?? '',
		missingAlertDays: backup?.missingAlertDays?.toString() ?? '',
		enabled: backup?.enabled ?? true,
	};
}

export function recurringBackupBody(values: BackupFormValues) {
	return {
		destinationId: values.destinationId,
		cronExpression: values.cronExpression.trim(),
		timezone: values.timezone,
		enabled: values.enabled,
		prefix: values.prefix.trim(),
		keepLatestCount: toOptionalNumber(values.keepLatestCount) ?? null,
		maximumAgeDays: toOptionalNumber(values.maximumAgeDays) ?? null,
		maximumTotalSizeGiB: toOptionalNumber(values.maximumTotalSizeGiB) ?? null,
		missingAlertDays: toOptionalNumber(values.missingAlertDays) ?? null,
	};
}
