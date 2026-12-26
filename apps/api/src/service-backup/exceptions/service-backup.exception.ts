/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { BadRequestException, NotFoundException } from '@nestjs/common';
import { DATABASE_IMPORT_MAXIMUM_BYTES } from '@snapflow/schemas/backup/constants/backup.constants';
import { formatBytes } from '@snapflow/schemas/common/utils/format-bytes.util';
import { apiError } from '../../common/utils/error/api-error.util';
import { DATABASE_IMPORT_ORGANIZATION_MAXIMUM_BYTES } from '../constants/service-backup.constants';
import { ServiceBackupErrorCode } from '../enums/service-backup-error-code.enum';

export const SERVICE_BACKUP_ERRORS = {
	notFound: () =>
		new NotFoundException(
			apiError(ServiceBackupErrorCode.NOT_FOUND, 'Backup not found')
		),
	engineUnsupported: () =>
		new BadRequestException(
			apiError(
				ServiceBackupErrorCode.ENGINE_UNSUPPORTED,
				'Redis and libSQL have no dump format that restores into a running server. Create a volume backup of the data volume instead; it stops the database briefly to copy consistent files.'
			)
		),
	engineRequired: (serviceName: string) =>
		new BadRequestException(
			apiError(
				ServiceBackupErrorCode.ENGINE_REQUIRED,
				`The image of ${serviceName} is not a known database. Choose its database engine.`
			)
		),
	serviceUnsupported: () =>
		new BadRequestException(
			apiError(
				ServiceBackupErrorCode.SERVICE_UNSUPPORTED,
				'Only databases and Compose projects have database backups. Create a volume backup for an application instead.'
			)
		),
	serviceNameRequired: () =>
		new BadRequestException(
			apiError(
				ServiceBackupErrorCode.SERVICE_NAME_REQUIRED,
				'Choose the Compose service whose container runs the database.'
			)
		),
	selectionUnsupported: () =>
		new BadRequestException(
			apiError(
				ServiceBackupErrorCode.SELECTION_UNSUPPORTED,
				'This service is a single database, so it takes no Compose service, engine, user or password. Remove them, then try again.'
			)
		),
	composeServiceNotDeployed: (serviceName: string) =>
		new BadRequestException(
			apiError(
				ServiceBackupErrorCode.COMPOSE_SERVICE_NOT_DEPLOYED,
				`The project has no deployed service ${serviceName}. Deploy the project, then try again.`
			)
		),
	credentialsMissing: (serviceName: string) =>
		new BadRequestException(
			apiError(
				ServiceBackupErrorCode.CREDENTIALS_MISSING,
				`The password of the database in ${serviceName} is missing. Its variables do not contain it, so enter the user and the password of the database.`
			)
		),
	databaseRequired: () =>
		new BadRequestException(
			apiError(
				ServiceBackupErrorCode.DATABASE_REQUIRED,
				'Enter the name of the database. This server has no default one.'
			)
		),
	databaseNameInvalid: (reason: string) =>
		new BadRequestException(
			apiError(ServiceBackupErrorCode.DATABASE_NAME_INVALID, reason)
		),
	dumpFormat: (expected: string) =>
		new BadRequestException(
			apiError(
				ServiceBackupErrorCode.DUMP_FORMAT,
				`The file is not a dump this database can read. Use ${expected}, plain or compressed with gzip.`
			)
		),
	dumpTruncated: () =>
		new BadRequestException(
			apiError(
				ServiceBackupErrorCode.DUMP_TRUNCATED,
				'The dump ends early, so data would be missing. Create the dump again and check that the dump command succeeds.'
			)
		),
	dumpSeveralDatabases: (hint: string) =>
		new BadRequestException(
			apiError(
				ServiceBackupErrorCode.DUMP_SEVERAL_DATABASES,
				`The dump holds more than one database. ${hint}`
			)
		),
	importTooLarge: () =>
		new BadRequestException(
			apiError(
				ServiceBackupErrorCode.IMPORT_TOO_LARGE,
				`A dump file can have at most ${formatBytes(DATABASE_IMPORT_MAXIMUM_BYTES)}. Put a larger file into a destination and restore it from there.`
			)
		),
	importStorageFull: () =>
		new BadRequestException(
			apiError(
				ServiceBackupErrorCode.IMPORT_STORAGE_FULL,
				`The uploaded dump files of your organization can use at most ${formatBytes(DATABASE_IMPORT_ORGANIZATION_MAXIMUM_BYTES)} together. Start or wait for the open imports, then try again. Files that are not imported are deleted after a day.`
			)
		),
	importNotUploaded: () =>
		new NotFoundException(
			apiError(
				ServiceBackupErrorCode.IMPORT_NOT_UPLOADED,
				'The dump file was not uploaded or was already imported. Start a new import and upload the file again.'
			)
		),
} as const;
