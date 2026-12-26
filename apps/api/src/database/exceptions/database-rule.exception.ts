/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { BadRequestException, ConflictException } from '@nestjs/common';
import type { DatabaseEngine } from '@snapflow/schemas/database/enums/database-engine.enum';
import { apiError } from '../../common/utils/error/api-error.util';
import { DatabaseErrorCode } from '../enums/database-error-code.enum';
import { unsupportedPasswordMessage } from '../utils/database-password-rule.util';

export class DatabaseDeploymentError extends Error {}

export const DATABASE_ERRORS = {
	notRunning: () =>
		new ConflictException(
			apiError(
				DatabaseErrorCode.NOT_RUNNING,
				'The database is not running, so its password cannot be changed. Start or deploy it, then try again.'
			)
		),
	deploymentInProgress: () =>
		new ConflictException(
			apiError(
				DatabaseErrorCode.DEPLOYMENT_IN_PROGRESS,
				'A deployment of the database is in progress. Wait for it to finish, then try again.'
			)
		),
	rootUserUnsupported: () =>
		new BadRequestException(
			apiError(
				DatabaseErrorCode.ROOT_USER_UNSUPPORTED,
				'Only MySQL and MariaDB have a separate root password. Change the password of the database user instead.'
			)
		),
	passwordCharactersUnsupported: (
		engine: DatabaseEngine,
		characters: readonly string[]
	) =>
		new BadRequestException(
			apiError(
				DatabaseErrorCode.PASSWORD_CHARACTERS_UNSUPPORTED,
				`${unsupportedPasswordMessage(engine, characters)}. Choose a password without them.`
			)
		),
	passwordChangePending: () =>
		new ConflictException(
			apiError(
				DatabaseErrorCode.PASSWORD_CHANGE_PENDING,
				'The previous password change is not confirmed yet. It is checked again every few minutes while the database runs. Try again once it has settled.'
			)
		),
	passwordChangeFailed: (cause?: unknown) =>
		new ConflictException(
			apiError(
				DatabaseErrorCode.PASSWORD_CHANGE_FAILED,
				'The database did not accept the new password. The previous password still works.'
			),
			{ cause }
		),
	passwordRejected: () =>
		new ConflictException(
			apiError(
				DatabaseErrorCode.PASSWORD_REJECTED,
				'The database rejected the stored password, so it was changed outside Snapflow. Set it back inside the database to the stored one, then try again.'
			)
		),
	rebuildNotConfirmed: (appName: string) =>
		new BadRequestException(
			apiError(
				DatabaseErrorCode.REBUILD_NOT_CONFIRMED,
				`Rebuilding starts the database over without its data. Send the app name ${appName} to confirm.`
			)
		),
	dataVolumeMismatch: (engine: DatabaseEngine) =>
		new BadRequestException(
			apiError(
				DatabaseErrorCode.DATA_VOLUME_MISMATCH,
				`The volume does not hold the data of a ${engine} database. Choose a volume that such a database used before.`
			)
		),
	tlsUnsupported: (engine: DatabaseEngine) =>
		new BadRequestException(
			apiError(
				DatabaseErrorCode.TLS_UNSUPPORTED,
				`The ${engine} server cannot encrypt its client connections with TLS, so TLS stays off.`
			)
		),
	dataNotMounted: (path: string) =>
		new DatabaseDeploymentError(
			`No data volume is mounted at ${path}, so the database would lose its data with every deployment. Add a volume mount at ${path}, then deploy again.`
		),
	versionBlocked: (reason: string) => new DatabaseDeploymentError(reason),
} as const;
