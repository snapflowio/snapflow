/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import * as z from 'zod';
import { safeDisplayString } from '../../common/fields/string.field';
import { databaseIdentifier } from '../../database/fields/database-credential.field';
import {
	SERVICE_MOUNT_MESSAGES,
	VOLUME_NAME_PATTERN,
} from '../../service/constants/service-mount.constants';
import {
	BACKUP_CREDENTIAL_PATTERN,
	BACKUP_CUSTOM_NAME_PATTERN,
	BACKUP_LIMITS,
	BACKUP_MESSAGES,
	BACKUP_PREFIX_PATTERN,
	DATABASE_IMPORT_MAXIMUM_BYTES,
} from '../constants/backup.constants';

const optionalLimit = (maximum: number, description: string) =>
	z.int().min(1).max(maximum).nullable().meta({ description });

export const backupNameField = safeDisplayString
	.min(1, BACKUP_MESSAGES.NAME_REQUIRED)
	.max(BACKUP_LIMITS.MAXIMUM_NAME_LENGTH);

export const backupPrefixField = z
	.string()
	.trim()
	.min(1, BACKUP_MESSAGES.PREFIX_REQUIRED)
	.max(BACKUP_LIMITS.MAXIMUM_PREFIX_LENGTH)
	.regex(BACKUP_PREFIX_PATTERN, BACKUP_MESSAGES.PREFIX)
	.meta({
		description:
			'Folder in the bucket; files go to a folder named after the service below it',
		example: 'production/',
	});

export const backupCustomNameField = z
	.string()
	.trim()
	.max(
		BACKUP_LIMITS.MAXIMUM_CUSTOM_NAME_LENGTH,
		BACKUP_MESSAGES.CUSTOM_NAME_LENGTH
	)
	.regex(BACKUP_CUSTOM_NAME_PATTERN, BACKUP_MESSAGES.CUSTOM_NAME)
	.meta({
		description: 'Text placed in the file name before the time',
		example: 'nightly',
	});

export const backupDatabaseNameField = databaseIdentifier
	.min(1, BACKUP_MESSAGES.DATABASE_REQUIRED)
	.meta({ description: 'Database on the server', example: 'app' });

const databaseCredentialField = z
	.string()
	.max(BACKUP_LIMITS.MAXIMUM_CREDENTIAL_LENGTH)
	.regex(BACKUP_CREDENTIAL_PATTERN, BACKUP_MESSAGES.CREDENTIAL);

export const backupDatabaseUserField = databaseCredentialField.meta({
	description:
		'User that signs in to a database of a Compose project; send it together with the password. Leave both out to use the ones from the variables of the container',
	example: 'postgres',
});

export const backupDatabasePasswordField = databaseCredentialField.meta({
	description:
		'Password that signs in to a database of a Compose project. Leave it out to use the one from the variables of the container',
});

export const backupVolumeNameField = z
	.string()
	.regex(VOLUME_NAME_PATTERN, SERVICE_MOUNT_MESSAGES.VOLUME_NAME)
	.meta({
		description: 'Name of the volume as set on the mount of the service',
		example: 'data',
	});

export const backupFileKeyField = z
	.string()
	.min(1, BACKUP_MESSAGES.FILE_REQUIRED)
	.max(BACKUP_LIMITS.MAXIMUM_FILE_KEY_LENGTH)
	.meta({ description: 'Key of the file in the bucket of the destination' });

export const keepLatestCountField = optionalLimit(
	BACKUP_LIMITS.MAXIMUM_KEEP_LATEST,
	'Number of newest files to keep; null keeps every file'
);

export const maximumAgeDaysField = optionalLimit(
	BACKUP_LIMITS.MAXIMUM_AGE_DAYS,
	'Days after which a file is deleted; null keeps files of any age. The newest file always stays'
);

export const maximumTotalSizeField = optionalLimit(
	BACKUP_LIMITS.MAXIMUM_TOTAL_SIZE_GIB,
	'Space in GiB the files may take; the oldest are deleted above it. The newest file always stays'
);

export const missingAlertDaysField = optionalLimit(
	BACKUP_LIMITS.MAXIMUM_ALERT_DAYS,
	'Days without a successful run after which a notification is sent; null sends none'
);

export const databaseImportSizeField = z
	.int()
	.min(1)
	.max(DATABASE_IMPORT_MAXIMUM_BYTES)
	.meta({ description: 'Size of the dump file in bytes' });
