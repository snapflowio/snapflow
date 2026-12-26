/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	BadRequestException,
	ConflictException,
	NotFoundException,
} from '@nestjs/common';
import { BACKUP_LIMITS } from '@snapflow/schemas/backup/constants/backup.constants';
import { apiError } from '../../common/utils/error/api-error.util';
import {
	BACKUP_FILE_KIND,
	type BackupFileKind,
} from '../constants/backup.constants';
import { BackupErrorCode } from '../enums/backup-error-code.enum';

const FILE_KIND_MESSAGE: Readonly<Record<BackupFileKind, string>> = {
	[BACKUP_FILE_KIND.DATABASE]:
		'This file is a database backup. Restore it from the backups of a database.',
	[BACKUP_FILE_KIND.VOLUME]:
		'This file is a volume backup. Restore it from the volume backups of a service.',
};

export const BACKUP_ERRORS = {
	limitReached: () =>
		new BadRequestException(
			apiError(
				BackupErrorCode.LIMIT_REACHED,
				`A service can have at most ${BACKUP_LIMITS.MAXIMUM_PER_SERVICE} backups. Delete a backup you no longer use, then try again.`
			)
		),
	operationRunning: () =>
		new ConflictException(
			apiError(
				BackupErrorCode.OPERATION_RUNNING,
				'A backup or restore of this service is still running. Wait until it finishes, then try again.'
			)
		),
	runEnded: () =>
		new ConflictException(
			apiError(
				BackupErrorCode.RUN_ENDED,
				'The run was stopped before the machine received it. Start the backup again.'
			)
		),
	fileNotFound: () =>
		new NotFoundException(
			apiError(
				BackupErrorCode.FILE_NOT_FOUND,
				'Backup file not found. Reload the list and pick another file.'
			)
		),
	fileKind: (kind: BackupFileKind) =>
		new BadRequestException(
			apiError(BackupErrorCode.FILE_KIND, FILE_KIND_MESSAGE[kind])
		),
	fileEngine: (source: string, target: string) =>
		new BadRequestException(
			apiError(
				BackupErrorCode.FILE_ENGINE,
				`This file was made by ${source}, and this database runs ${target}. Restore it into a ${source} database.`
			)
		),
	fileVersion: (reason: string) =>
		new BadRequestException(apiError(BackupErrorCode.FILE_VERSION, reason)),
} as const;
