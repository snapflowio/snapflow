/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { DatabaseEngine } from '@snapflow/schemas/database/enums/database-engine.enum';
import type { DatabaseEngineDefinition } from '../types/database-engine.types';
import { LIBSQL_ENGINE } from './libsql.engine';
import { MARIADB_ENGINE } from './mariadb.engine';
import { MONGO_ENGINE } from './mongo.engine';
import { MYSQL_ENGINE } from './mysql.engine';
import { POSTGRES_ENGINE } from './postgres.engine';
import { REDIS_ENGINE } from './redis.engine';

export const DATABASE_ENGINES: Readonly<
	Record<DatabaseEngine, DatabaseEngineDefinition>
> = {
	[DatabaseEngine.POSTGRES]: POSTGRES_ENGINE,
	[DatabaseEngine.MYSQL]: MYSQL_ENGINE,
	[DatabaseEngine.MARIADB]: MARIADB_ENGINE,
	[DatabaseEngine.MONGO]: MONGO_ENGINE,
	[DatabaseEngine.REDIS]: REDIS_ENGINE,
	[DatabaseEngine.LIBSQL]: LIBSQL_ENGINE,
};
