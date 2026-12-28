/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MYSQL_ROOT_USER } from '@snapflow/schemas/database/constants/database-engine.constants';
import { DatabaseEngine } from '@snapflow/schemas/database/enums/database-engine.enum';
import { SERVICE_BACKUP_ERRORS } from '../exceptions/service-backup.exception';
import type {
	ContainerDatabase,
	DatabaseAccount,
	DatabaseSelection,
} from '../types/database-target.types';

type ContainerEnv = Readonly<Record<string, string>>;

type ContainerDatabaseReader = (env: ContainerEnv) => ContainerDatabase;

const POSTGRES_DEFAULT_USER = 'postgres';
const POSTGRES_TRUST_METHOD = 'trust';
const MONGO_DEFAULT_USER = 'root';
const MONGO_ROOT_VARIABLE = /^MONGO(?:_INITDB|DB)_ROOT_/;
const ENABLED_VALUE = /^(?:yes|true|1)$/i;

const WITHOUT_SIGN_IN: DatabaseAccount = {
	databaseUser: '',
	secrets: { password: '', rootPassword: null },
};

const CONTAINER_DATABASE_READERS: Readonly<
	Record<DatabaseEngine, ContainerDatabaseReader | null>
> = {
	[DatabaseEngine.POSTGRES]: postgresDatabase,
	[DatabaseEngine.MYSQL]: (env) => mysqlDatabase(env, ['MYSQL']),
	[DatabaseEngine.MARIADB]: (env) => mysqlDatabase(env, ['MARIADB', 'MYSQL']),
	[DatabaseEngine.MONGO]: mongoDatabase,
	[DatabaseEngine.REDIS]: null,
	[DatabaseEngine.LIBSQL]: null,
};

export function containerDatabase(
	engine: DatabaseEngine,
	env: ContainerEnv
): ContainerDatabase {
	const read = CONTAINER_DATABASE_READERS[engine];
	if (!read) throw SERVICE_BACKUP_ERRORS.engineUnsupported();
	return read(env);
}

export function selectedAccount(
	{ account, defaultUser }: ContainerDatabase,
	{ databaseUser, databasePassword }: DatabaseSelection
): DatabaseAccount | null {
	if (!databaseUser && !databasePassword) return account;
	return databasePassword
		? {
				databaseUser: databaseUser || defaultUser,
				secrets: { password: databasePassword, rootPassword: null },
			}
		: null;
}

function postgresDatabase(env: ContainerEnv): ContainerDatabase {
	const configuredUser = variable(env, [
		'POSTGRES_USER',
		'POSTGRESQL_USERNAME',
	]);
	const databaseUser = configuredUser ?? POSTGRES_DEFAULT_USER;
	const passwordless =
		env.POSTGRES_HOST_AUTH_METHOD === POSTGRES_TRUST_METHOD ||
		enabled(env, ['ALLOW_EMPTY_PASSWORD']);
	const password =
		variable(env, ['POSTGRES_PASSWORD', 'POSTGRESQL_PASSWORD']) ??
		(passwordless ? '' : null);
	return {
		defaultUser: databaseUser,
		account:
			password === null
				? null
				: { databaseUser, secrets: { password, rootPassword: null } },
		defaultDatabaseName:
			variable(env, ['POSTGRES_DB', 'POSTGRESQL_DATABASE', 'POSTGRES_USER']) ??
			POSTGRES_DEFAULT_USER,
	};
}

function mysqlDatabase(
	env: ContainerEnv,
	prefixes: readonly string[]
): ContainerDatabase {
	const names = (suffix: string) =>
		prefixes.map((prefix) => `${prefix}_${suffix}`);
	const user = variable(env, names('USER'));
	const password = variable(env, names('PASSWORD'));
	const passwordless = enabled(env, [
		...names('ALLOW_EMPTY_PASSWORD'),
		...names('ALLOW_EMPTY_ROOT_PASSWORD'),
		'ALLOW_EMPTY_PASSWORD',
	]);
	const rootPassword =
		variable(env, names('ROOT_PASSWORD')) ?? (passwordless ? '' : null);
	return {
		defaultUser: MYSQL_ROOT_USER,
		account: mysqlAccount(user, password, rootPassword),
		defaultDatabaseName: variable(env, names('DATABASE')),
	};
}

function mysqlAccount(
	user: string | null,
	password: string | null,
	rootPassword: string | null
): DatabaseAccount | null {
	if (rootPassword !== null) {
		return {
			databaseUser: user ?? MYSQL_ROOT_USER,
			secrets: { password: password ?? rootPassword, rootPassword },
		};
	}
	return user && password
		? { databaseUser: user, secrets: { password, rootPassword } }
		: null;
}

function mongoDatabase(env: ContainerEnv): ContainerDatabase {
	const defaultUser =
		variable(env, ['MONGO_INITDB_ROOT_USERNAME', 'MONGODB_ROOT_USER']) ??
		MONGO_DEFAULT_USER;
	const password = variable(env, [
		'MONGO_INITDB_ROOT_PASSWORD',
		'MONGODB_ROOT_PASSWORD',
	]);
	const protectedServer = Object.keys(env).some((name) =>
		MONGO_ROOT_VARIABLE.test(name)
	);
	const openAccount = protectedServer ? null : WITHOUT_SIGN_IN;
	return {
		defaultUser,
		account: password
			? {
					databaseUser: defaultUser,
					secrets: { password, rootPassword: null },
				}
			: openAccount,
		defaultDatabaseName: variable(env, [
			'MONGO_INITDB_DATABASE',
			'MONGODB_DATABASE',
		]),
	};
}

function variable(env: ContainerEnv, names: readonly string[]): string | null {
	const name = names.find((candidate) => env[candidate]);
	return name ? env[name] : null;
}

function enabled(env: ContainerEnv, names: readonly string[]): boolean {
	return names.some((name) => ENABLED_VALUE.test(env[name] ?? ''));
}
