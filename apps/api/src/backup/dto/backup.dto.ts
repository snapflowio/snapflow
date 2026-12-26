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
	backupFileKeyField,
	backupPrefixField,
	keepLatestCountField,
	maximumAgeDaysField,
	maximumTotalSizeField,
	missingAlertDaysField,
} from '@snapflow/schemas/backup/schemas/backup-fields.schema';
import { DEFAULT_TIME_ZONE } from '@snapflow/schemas/common/constants/cron.constants';
import {
	cronExpressionField,
	timeZoneField,
} from '@snapflow/schemas/common/fields/cron.field';
import { queryBoolean } from '@snapflow/schemas/common/fields/query.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { deploymentStatusSchema } from '@snapflow/schemas/deployment/enums/deployment-status.enum';
import * as z from 'zod';
import { flag } from '../../common/dto/fields/boolean.field';
import {
	nullableTimestamp,
	TIMESTAMP_EXAMPLE,
} from '../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../common/utils/time.util';
import type { DestinationFilePage } from '../../destination/types/destination.types';
import { serviceSummarySchema } from '../../service/dto/service-summary.dto';
import type { RecurringBackup } from '../entities/recurring-backup.entity';
import type { BackupListDetails } from '../types/recurring-backup.types';
import { fileName } from '../utils/backup-object.util';

const timestamp = z.iso.datetime().meta({ example: TIMESTAMP_EXAMPLE });

const enabled = flag('Run the backup whenever the cron expression is due');

export const recurringBackupShape = {
	id: z.uuid(),
	serviceId: z.uuid(),
	destinationId: z.uuid(),
	appName: z.string().meta({
		description: 'Start of every file name this backup writes',
		example: 'backup-k3v9qa',
	}),
	cronExpression: z.string().meta({ example: '0 3 * * *' }),
	timezone: z.string().meta({ example: 'Europe/Berlin' }),
	enabled,
	prefix: backupPrefixField,
	keepLatestCount: keepLatestCountField,
	maximumAgeDays: maximumAgeDaysField,
	maximumTotalSizeGiB: maximumTotalSizeField,
	missingAlertDays: missingAlertDaysField,
	nextRunAt: nullableTimestamp.meta({
		description: 'Next time the backup runs; null while it is turned off',
	}),
	lastSucceededAt: nullableTimestamp.meta({
		description: 'When a run last succeeded; null before the first one',
	}),
	createdAt: timestamp,
	updatedAt: timestamp,
};

export const backupListShape = {
	service: serviceSummarySchema,
	destinationName: z.string(),
	lastRun: z
		.object({
			id: z.string(),
			status: deploymentStatusSchema,
			errorMessage: z.string().nullable(),
			createdAt: timestamp,
		})
		.nullable()
		.meta({ description: 'Latest run; null before the first one' }),
};

const backupListDto = z.object(backupListShape);

export function toBackupListFields({
	service,
	destinationName,
	lastRun,
}: BackupListDetails): z.input<typeof backupListDto> {
	return {
		service,
		destinationName,
		lastRun: lastRun && {
			...lastRun,
			createdAt: lastRun.createdAt.toISOString(),
		},
	};
}

const recurringBackupDto = z.object(recurringBackupShape);

export function toRecurringBackupDto(
	backup: RecurringBackup
): z.input<typeof recurringBackupDto> {
	return {
		id: backup.id,
		serviceId: backup.serviceId,
		destinationId: backup.destinationId,
		appName: backup.appName,
		cronExpression: backup.cronExpression,
		timezone: backup.timezone,
		enabled: backup.enabled,
		prefix: backup.prefix,
		keepLatestCount: backup.keepLatestCount,
		maximumAgeDays: backup.maximumAgeDays,
		maximumTotalSizeGiB: backup.maximumTotalSizeGiB,
		missingAlertDays: backup.missingAlertDays,
		nextRunAt: toIsoStringOrNull(backup.nextRunAt),
		lastSucceededAt: toIsoStringOrNull(backup.lastSucceededAt),
		createdAt: backup.createdAt.toISOString(),
		updatedAt: backup.updatedAt.toISOString(),
	};
}

export const updateRecurringBackupShape = {
	destinationId: z.uuid(),
	cronExpression: cronExpressionField,
	timezone: timeZoneField,
	enabled,
	prefix: backupPrefixField,
	keepLatestCount: keepLatestCountField,
	maximumAgeDays: maximumAgeDaysField,
	maximumTotalSizeGiB: maximumTotalSizeField,
	missingAlertDays: missingAlertDaysField,
};

export const createRecurringBackupShape = {
	destinationId: z.uuid(),
	cronExpression: cronExpressionField,
	timezone: timeZoneField.default(DEFAULT_TIME_ZONE),
	enabled: enabled.default(true),
	prefix: backupPrefixField.default(DEFAULT_BACKUP_PREFIX),
	keepLatestCount: keepLatestCountField.default(null),
	maximumAgeDays: maximumAgeDaysField.default(null),
	maximumTotalSizeGiB: maximumTotalSizeField.default(null),
	missingAlertDays: missingAlertDaysField.default(null),
};

export const backupFileListSchema = contract(
	'BackupFileList',
	z.object({
		files: z.array(
			z.object({
				key: z.string().meta({ description: 'Key in the bucket' }),
				name: z.string(),
				sizeBytes: z.number(),
				modifiedAt: timestamp,
				encrypted: flag(
					'The file is encrypted with the age key of the destination'
				),
			})
		),
		truncated: flag(
			'More files exist than are listed; narrow the search to see them'
		),
	})
);

export type BackupFileListDto = z.input<typeof backupFileListSchema>;

export function toBackupFileListDto({
	files,
	truncated,
}: DestinationFilePage): BackupFileListDto {
	return {
		files: files.map(({ key, sizeBytes, modifiedAt, encrypted }) => ({
			key,
			name: fileName(key),
			sizeBytes,
			modifiedAt: modifiedAt.toISOString(),
			encrypted,
		})),
		truncated,
	};
}

export const backupFilesQuerySchema = z.strictObject({
	search: z
		.string()
		.trim()
		.max(BACKUP_LIMITS.MAXIMUM_SEARCH_LENGTH)
		.optional()
		.meta({ description: 'Part of the file name' }),
});

export type BackupFilesQueryDto = z.output<typeof backupFilesQuerySchema>;

export const destinationFilesQuerySchema = z.strictObject({
	search: z
		.string()
		.trim()
		.max(BACKUP_LIMITS.MAXIMUM_FILE_KEY_LENGTH)
		.optional()
		.meta({
			description:
				'Folder and part of the file name; everything up to the last slash is the folder',
			example: 'production/shop-db-k3v9qa/backup',
		}),
});

export type DestinationFilesQueryDto = z.output<
	typeof destinationFilesQuerySchema
>;

export const backupFileQuerySchema = z.strictObject({
	file: backupFileKeyField,
});

export type BackupFileQueryDto = z.output<typeof backupFileQuerySchema>;

export const backupDownloadSchema = contract(
	'BackupDownload',
	z.object({
		url: z.url().meta({ description: 'Download link, valid for 15 minutes' }),
	})
);

export type BackupDownloadDto = z.input<typeof backupDownloadSchema>;

export const deleteBackupQuerySchema = z.strictObject({
	deleteFiles: queryBoolean().meta({
		description:
			'Also delete the files of the backup from the destination; by default they stay',
	}),
});

export type DeleteBackupQueryDto = z.output<typeof deleteBackupQuerySchema>;

export const destinationFileShape = {
	destinationId: z.uuid(),
	file: backupFileKeyField,
};
