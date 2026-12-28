/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { join } from 'node:path';
import { type EntityClass, MetadataStorage } from '@mikro-orm/core';
import { Migrator } from '@mikro-orm/migrations';
import { defineConfig } from '@mikro-orm/postgresql';
import { ONE_OFF_DATABASE_POOL_MAX } from '../config/constants/process-role.constants';
import { databaseEnvironment } from '../config/environment/namespaces/database.environment';
import { readEnvironment } from '../config/environment/utils/read-environment.util';
import { createDatabaseConfig } from '../config/factories/infrastructure-config.factory';
import { postgresSessionOptions } from '../config/utils/postgres-session-options.util';
import { ENTITY_MAPPING_OPTIONS } from '../infra/database/config/entity-mapping.config';
import { ExtensionMigrationGenerator } from '../infra/database/migrations/extension-migration.generator';
import { MIGRATIONS } from './migration-list';

const entityModules = import.meta.glob<Record<string, unknown>>(
	'../**/*.{entity,embeddable}.ts',
	{ eager: true }
);
const entities = Object.values(entityModules).flatMap((entityModule) =>
	Object.values(entityModule).filter(
		(exportedValue): exportedValue is EntityClass<object> =>
			typeof exportedValue === 'function' &&
			MetadataStorage.isKnownEntity(exportedValue.name)
	)
);
const environment = readEnvironment(process.env, [databaseEnvironment]);
const database = createDatabaseConfig(environment, ONE_OFF_DATABASE_POOL_MAX);
const sessionOptions = postgresSessionOptions({
	lock_timeout: environment.values.DATABASE_MIGRATION_LOCK_TIMEOUT_MS,
	statement_timeout: environment.values.DATABASE_MIGRATION_STATEMENT_TIMEOUT_MS,
});

export default defineConfig({
	...ENTITY_MAPPING_OPTIONS,
	clientUrl: database.url,
	debug: database.debug,
	slowQueryThreshold: database.slowQueryThresholdMilliseconds,
	discovery: { warnWhenNoEntities: false },
	driverOptions: { ...database.driverOptions, options: sessionOptions },
	entities,
	extensions: [Migrator],
	pool: {
		idleTimeoutMillis: database.pool.idleTimeoutMillis,
		max: database.pool.max,
		min: database.pool.min,
	},
	multipleStatements: false,
	migrations: {
		allOrNothing: false,
		fileName: (timestamp: string) => `${timestamp}-migration`,
		generator: ExtensionMigrationGenerator,
		migrationsList: MIGRATIONS,
		path: import.meta.dirname,
		pathTs: join(process.cwd(), 'src/migrations'),
		snapshot: true,
		snapshotOnMigrate: false,
		snapshotName: 'snapflow',
	},
});
