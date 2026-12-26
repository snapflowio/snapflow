/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { DatabaseEngine, type VolumeDatabaseData } from '@snapflow/api-client';
import type { IconComponent } from '#lib/components/icons/icon-component.ts';
import Libsql from '#lib/components/icons/libsql.svelte';
import Mariadb from '#lib/components/icons/mariadb.svelte';
import Mongodb from '#lib/components/icons/mongodb.svelte';
import Mysql from '#lib/components/icons/mysql.svelte';
import Postgresql from '#lib/components/icons/postgresql.svelte';
import Redis from '#lib/components/icons/redis.svelte';

export const DATABASE_ENGINE_LABEL: Readonly<Record<DatabaseEngine, string>> = {
	[DatabaseEngine.Postgres]: 'PostgreSQL',
	[DatabaseEngine.Mysql]: 'MySQL',
	[DatabaseEngine.Mariadb]: 'MariaDB',
	[DatabaseEngine.Mongo]: 'MongoDB',
	[DatabaseEngine.Redis]: 'Redis',
	[DatabaseEngine.Libsql]: 'libSQL',
};

export const DATABASE_ENGINE_ICON: Readonly<
	Record<DatabaseEngine, IconComponent>
> = {
	[DatabaseEngine.Postgres]: Postgresql,
	[DatabaseEngine.Mysql]: Mysql,
	[DatabaseEngine.Mariadb]: Mariadb,
	[DatabaseEngine.Mongo]: Mongodb,
	[DatabaseEngine.Redis]: Redis,
	[DatabaseEngine.Libsql]: Libsql,
};

export function databaseDataLabel({
	engine,
	image,
	version,
}: VolumeDatabaseData): string {
	return version
		? `${DATABASE_ENGINE_LABEL[engine]} ${version}`
		: `${DATABASE_ENGINE_LABEL[engine]} (${image})`;
}

export const DATABASE_ENGINES: readonly DatabaseEngine[] =
	Object.values(DatabaseEngine);

export function parseDatabaseEngine(value: string): DatabaseEngine | undefined {
	return DATABASE_ENGINES.find((engine) => engine === value);
}
