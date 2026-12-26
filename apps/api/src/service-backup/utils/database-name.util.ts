/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	DATABASE_ENGINE_PROFILES,
	type DatabaseEngineProfile,
} from '@snapflow/schemas/database/constants/database-engine.constants';
import { databaseIdentifier } from '@snapflow/schemas/database/fields/database-credential.field';
import { SERVICE_BACKUP_ERRORS } from '../exceptions/service-backup.exception';
import type { DatabaseTarget } from '../types/database-target.types';

export function resolveDatabaseName(
	{
		engine,
		defaultDatabaseName,
	}: Pick<DatabaseTarget, 'engine' | 'defaultDatabaseName'>,
	requested: string | undefined
): string {
	const databaseName = requested ?? defaultDatabaseName;
	if (!databaseName) throw SERVICE_BACKUP_ERRORS.databaseRequired();
	const {
		databaseNameMaxLength,
		reservedDatabaseNames,
	}: DatabaseEngineProfile = DATABASE_ENGINE_PROFILES[engine];
	if (!databaseIdentifier.safeParse(databaseName).success) {
		throw SERVICE_BACKUP_ERRORS.databaseNameInvalid(
			`The database name ${databaseName} cannot be used. It must start with a letter or underscore and contain only letters, digits, underscores and hyphens.`
		);
	}
	if (databaseName.length > databaseNameMaxLength) {
		throw SERVICE_BACKUP_ERRORS.databaseNameInvalid(
			`The database name can have at most ${databaseNameMaxLength} characters.`
		);
	}
	if (reservedDatabaseNames.includes(databaseName)) {
		throw SERVICE_BACKUP_ERRORS.databaseNameInvalid(
			`${databaseName} is a system database. Choose a database with your own data.`
		);
	}
	return databaseName;
}
