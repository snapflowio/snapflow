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

import { DatabaseEngine } from '../enums/database-engine.enum';

export interface DatabaseEngineProfile {
	image: string;
	port: number;
	user: string;
	fixedUser: boolean;
	databaseName: string | null;
	rootPassword: boolean;
	passwordExcludedCharacters: string;
	userMaxLength: number;
	databaseNameMaxLength: number;
	reservedUsers: readonly string[];
	reservedDatabaseNames: readonly string[];
}

export const MYSQL_ROOT_USER = 'root';

const MYSQL_PASSWORD_EXCLUDED_CHARACTERS = `'"\\`;

const MYSQL_LIMITS = {
	userMaxLength: 32,
	databaseNameMaxLength: 64,
	reservedUsers: [MYSQL_ROOT_USER],
	reservedDatabaseNames: [
		'information_schema',
		'mysql',
		'performance_schema',
		'sys',
	],
} as const;

const DEFAULT_LIMITS = {
	passwordExcludedCharacters: '',
	userMaxLength: 63,
	databaseNameMaxLength: 63,
	reservedUsers: [],
	reservedDatabaseNames: [],
} as const;

export const DATABASE_ENGINE_PROFILES = {
	[DatabaseEngine.POSTGRES]: {
		image: 'postgres:18',
		port: 5432,
		user: 'postgres',
		fixedUser: false,
		databaseName: 'postgres',
		rootPassword: false,
		...DEFAULT_LIMITS,
		reservedDatabaseNames: ['template0', 'template1'],
	},
	[DatabaseEngine.MYSQL]: {
		image: 'mysql:8.4',
		port: 3306,
		user: 'mysql',
		fixedUser: false,
		databaseName: 'app',
		rootPassword: true,
		...MYSQL_LIMITS,
		passwordExcludedCharacters: MYSQL_PASSWORD_EXCLUDED_CHARACTERS,
	},
	[DatabaseEngine.MARIADB]: {
		image: 'mariadb:11.8',
		port: 3306,
		user: 'mariadb',
		fixedUser: false,
		databaseName: 'app',
		rootPassword: true,
		...MYSQL_LIMITS,
		passwordExcludedCharacters: '',
	},
	[DatabaseEngine.MONGO]: {
		image: 'mongo:8.0',
		port: 27_017,
		user: 'mongo',
		fixedUser: false,
		databaseName: null,
		rootPassword: false,
		...DEFAULT_LIMITS,
		reservedDatabaseNames: ['admin', 'config', 'local'],
	},
	[DatabaseEngine.REDIS]: {
		image: 'redis:8',
		port: 6379,
		user: 'default',
		fixedUser: true,
		databaseName: null,
		rootPassword: false,
		...DEFAULT_LIMITS,
	},
	[DatabaseEngine.LIBSQL]: {
		image: 'ghcr.io/tursodatabase/libsql-server:v0.24.32',
		port: 8080,
		user: 'libsql',
		fixedUser: false,
		databaseName: null,
		rootPassword: false,
		...DEFAULT_LIMITS,
	},
} as const satisfies Record<DatabaseEngine, DatabaseEngineProfile>;

export const LIBSQL_PORTS = {
	HTTP: DATABASE_ENGINE_PROFILES[DatabaseEngine.LIBSQL].port,
	GRPC: 5001,
	ADMIN: 5000,
} as const;

export const MONGO_REPLICA_SET_NAME = 'rs0';

export const DATABASE_PASSWORD_LIMITS = {
	MINIMUM_LENGTH: 8,
	MAXIMUM_LENGTH: 128,
	GENERATED_LENGTH: 32,
} as const;

export const DATABASE_PASSWORD_ALPHABET =
	'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
