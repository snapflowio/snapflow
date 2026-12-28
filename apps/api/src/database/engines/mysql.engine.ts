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
	MYSQL_ROOT_USER,
} from '@snapflow/schemas/database/constants/database-engine.constants';
import { DatabaseAccount } from '@snapflow/schemas/database/enums/database-account.enum';
import { DatabaseEngine } from '@snapflow/schemas/database/enums/database-engine.enum';
import { DATABASE_PASSWORD_EXIT } from '../constants/database-password.constants';
import { DATABASE_TLS_PATHS } from '../constants/database-tls.constants';
import type {
	DatabaseCommand,
	DatabaseEngineDefinition,
	DatabasePasswordChange,
	DatabaseVersion,
} from '../types/database-engine.types';
import { connectionUrl } from '../utils/connection-url.util';
import {
	databaseLaunch,
	SERVER_KEY_FILE,
	shellLines,
} from '../utils/database-launch.util';
import {
	downgradeBlocker,
	formatDatabaseVersion,
} from '../utils/database-version.util';
import { shellCommand } from '../utils/shell-command.util';

const STRING_SPECIAL_CHARACTERS = /['\\]/g;

const ANY_HOST = '%';
const LOCAL_HOST = 'localhost';

const SERVER_USER = 'mysql';

const TLS_CONNECTION_OPTIONS = { 'ssl-mode': 'REQUIRED' } as const;

const TLS_OPTION_FILE = {
	path: '/etc/mysql/conf.d/database-tls.cnf',
	write: shellLines([
		'[mysqld]',
		`ssl-cert=${DATABASE_TLS_PATHS.CERTIFICATE}`,
		`ssl-key=${DATABASE_TLS_PATHS.KEY}`,
	]),
} as const;

export const MYSQL_TLS_SUPPORT = { launchers: null } as const;

export function mysqlTlsRuntime(server: string) {
	return {
		launch: databaseLaunch(SERVER_USER, server, [
			SERVER_KEY_FILE,
			TLS_OPTION_FILE,
		]),
	};
}

export function mysqlConnectionQuery(tls: boolean) {
	return tls ? TLS_CONNECTION_OPTIONS : {};
}

const SERVER_PROGRAM = 'mysqld';

const MYSQL_LOOPBACK = '-h 127.0.0.1 --ssl-mode=PREFERRED';

const SERIES_BEFORE_LONG_TERM_SUPPORT = { major: 8, minor: 4 } as const;

interface MysqlClients {
	client: string;
	admin: string;
	loopback: string;
}

function passwordScript({ client, admin, loopback }: MysqlClients): string {
	return `exec >/dev/null 2>&1
login() {
	MYSQL_PWD="$1" ${client} ${loopback} -u "$DATABASE_ACCOUNT" -e 'SELECT 1'
}
change() {
	printf '%s' "$STATEMENT" | MYSQL_PWD="$1" ${client} ${loopback} -u ${MYSQL_ROOT_USER}
}
${admin} ${loopback} ping || exit ${DATABASE_PASSWORD_EXIT.UNREACHABLE}
change "$ROOT_PASSWORD" || change "$NEXT_PASSWORD"
login "$NEXT_PASSWORD" && exit ${DATABASE_PASSWORD_EXIT.APPLIED}
login "$CURRENT_PASSWORD" && exit ${DATABASE_PASSWORD_EXIT.KEPT}
exit ${DATABASE_PASSWORD_EXIT.REJECTED}`;
}

export function quotedMysqlText(value: string): string {
	return `'${value.replace(STRING_SPECIAL_CHARACTERS, '\\$&')}'`;
}

export function mysqlPasswordChange(
	clients: MysqlClients,
	{ account, databaseUser, secrets, next }: DatabasePasswordChange
): DatabaseCommand {
	const root = account === DatabaseAccount.ROOT;
	const user = root ? MYSQL_ROOT_USER : databaseUser;
	const hosts = root ? [LOCAL_HOST, ANY_HOST] : [ANY_HOST];
	const rootPassword = secrets.rootPassword ?? '';
	return {
		command: shellCommand(passwordScript(clients)),
		env: {
			DATABASE_ACCOUNT: user,
			ROOT_PASSWORD: rootPassword,
			CURRENT_PASSWORD: root ? rootPassword : secrets.password,
			NEXT_PASSWORD: next,
			STATEMENT: [
				"SET SESSION sql_mode = ''",
				...hosts.map(
					(host) =>
						`ALTER USER IF EXISTS ${quotedMysqlText(user)}@${quotedMysqlText(host)} IDENTIFIED BY ${quotedMysqlText(next)}`
				),
			].join(';\n'),
		},
	};
}

function releaseSeries({ major, minor }: DatabaseVersion): number {
	const { major: ltsMajor, minor: ltsMinor } = SERIES_BEFORE_LONG_TERM_SUPPORT;
	if (major < ltsMajor) return ltsMajor - 1;
	if (major === ltsMajor)
		return (minor ?? 0) < ltsMinor ? ltsMajor : ltsMajor + 1;
	return major + 1;
}

export const MYSQL_ENGINE: DatabaseEngineDefinition = {
	dataPath: '/var/lib/mysql',
	dataPathVariable: null,
	versionVariable: 'MYSQL_VERSION',
	healthCheck: {
		probe: {
			kind: 'exec',
			command: ['mysqladmin', 'ping', '-h', '127.0.0.1', '--silent'],
		},
		intervalSeconds: 15,
		timeoutSeconds: 5,
		retries: 5,
		startIntervalSeconds: 2,
	},
	stopGracePeriodSeconds: 60,
	tls: {
		port: DATABASE_ENGINE_PROFILES[DatabaseEngine.MYSQL].port,
		...MYSQL_TLS_SUPPORT,
	},
	runtime: (
		{ databaseName, databaseUser },
		{ password, rootPassword },
		tls
	) => ({
		env: {
			MYSQL_DATABASE: databaseName ?? '',
			MYSQL_USER: databaseUser,
			MYSQL_PASSWORD: password,
			MYSQL_ROOT_PASSWORD: rootPassword ?? '',
		},
		...(tls ? mysqlTlsRuntime(SERVER_PROGRAM) : {}),
	}),
	connectionUrl: (
		{ databaseName, databaseUser },
		{ password },
		endpoint,
		tls
	) =>
		connectionUrl({
			scheme: 'mysql',
			user: databaseUser,
			password,
			endpoint,
			path: databaseName ?? '',
			query: mysqlConnectionQuery(tls),
		}),
	upgradeBlocker: (from, to) =>
		downgradeBlocker(from, to) ??
		(releaseSeries(to) - releaseSeries(from) > 1
			? `MySQL cannot upgrade from ${formatDatabaseVersion(from)} to ${formatDatabaseVersion(to)} in one step. Deploy the release series in between first, for example 8.0, then 8.4, then 9.`
			: null),
	changePassword: (change) =>
		mysqlPasswordChange(
			{ client: 'mysql', admin: 'mysqladmin', loopback: MYSQL_LOOPBACK },
			change
		),
};
