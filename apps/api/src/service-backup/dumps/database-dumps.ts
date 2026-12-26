/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { DatabaseEngine } from '@snapflow/schemas/database/enums/database-engine.enum';
import { SERVICE_BACKUP_ERRORS } from '../exceptions/service-backup.exception';
import type { DatabaseDumpDefinition } from '../types/database-dump.types';
import { MONGO_DUMP } from './mongo.dump';
import { MARIADB_DUMP, MYSQL_DUMP } from './mysql.dump';
import { POSTGRES_DUMP } from './postgres.dump';

export const DATABASE_DUMPS: Readonly<
	Record<DatabaseEngine, DatabaseDumpDefinition | null>
> = {
	[DatabaseEngine.POSTGRES]: POSTGRES_DUMP,
	[DatabaseEngine.MYSQL]: MYSQL_DUMP,
	[DatabaseEngine.MARIADB]: MARIADB_DUMP,
	[DatabaseEngine.MONGO]: MONGO_DUMP,
	[DatabaseEngine.REDIS]: null,
	[DatabaseEngine.LIBSQL]: null,
};

export function requireDatabaseDump(
	engine: DatabaseEngine
): DatabaseDumpDefinition {
	const definition = DATABASE_DUMPS[engine];
	if (!definition) throw SERVICE_BACKUP_ERRORS.engineUnsupported();
	return definition;
}
