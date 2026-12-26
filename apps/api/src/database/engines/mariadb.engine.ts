/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { DATABASE_ENGINE_PROFILES } from '@snapflow/schemas/database/constants/database-engine.constants';
import { DatabaseEngine } from '@snapflow/schemas/database/enums/database-engine.enum';
import type { DatabaseEngineDefinition } from '../types/database-engine.types';
import { connectionUrl } from '../utils/connection-url.util';
import { downgradeBlocker } from '../utils/database-version.util';
import {
	MYSQL_TLS_SUPPORT,
	mysqlConnectionQuery,
	mysqlPasswordChange,
	mysqlTlsRuntime,
} from './mysql.engine';

const SERVER_PROGRAM = 'mariadbd';

const LOOPBACK = '-h 127.0.0.1 --skip-ssl-verify-server-cert';

export const MARIADB_ENGINE: DatabaseEngineDefinition = {
	dataPath: '/var/lib/mysql',
	dataPathVariable: null,
	versionVariable: 'MARIADB_VERSION',
	healthCheck: {
		probe: {
			kind: 'exec',
			command: ['healthcheck.sh', '--connect', '--innodb_initialized'],
		},
		intervalSeconds: 15,
		timeoutSeconds: 5,
		retries: 5,
		startIntervalSeconds: 2,
	},
	stopGracePeriodSeconds: 60,
	tls: {
		port: DATABASE_ENGINE_PROFILES[DatabaseEngine.MARIADB].port,
		...MYSQL_TLS_SUPPORT,
	},
	runtime: (
		{ databaseName, databaseUser },
		{ password, rootPassword },
		tls
	) => ({
		env: {
			MARIADB_DATABASE: databaseName ?? '',
			MARIADB_USER: databaseUser,
			MARIADB_PASSWORD: password,
			MARIADB_ROOT_PASSWORD: rootPassword ?? '',
			MARIADB_AUTO_UPGRADE: '1',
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
			scheme: 'mariadb',
			user: databaseUser,
			password,
			endpoint,
			path: databaseName ?? '',
			query: mysqlConnectionQuery(tls),
		}),
	upgradeBlocker: downgradeBlocker,
	changePassword: (change) =>
		mysqlPasswordChange(
			{ client: 'mariadb', admin: 'mariadb-admin', loopback: LOOPBACK },
			change
		),
};
