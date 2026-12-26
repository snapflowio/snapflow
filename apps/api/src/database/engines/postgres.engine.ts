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
import { DATABASE_IMAGE_ENTRYPOINT } from '../constants/database-launch.constants';
import { DATABASE_PASSWORD_EXIT } from '../constants/database-password.constants';
import { DATABASE_TLS_PATHS } from '../constants/database-tls.constants';
import type { DatabaseEngineDefinition } from '../types/database-engine.types';
import { connectionUrl } from '../utils/connection-url.util';
import { databaseLaunch, SERVER_KEY_FILE } from '../utils/database-launch.util';
import {
	downgradeBlocker,
	formatDatabaseVersion,
} from '../utils/database-version.util';
import { scramVerifier } from '../utils/scram-verifier.util';
import { shellCommand } from '../utils/shell-command.util';

const SERVER_USER = 'postgres';
const SERVER_PROGRAM = 'postgres';

const SERVER_SETTING = '-c';

const TLS_SETTINGS = {
	ssl: 'on',
	ssl_cert_file: DATABASE_TLS_PATHS.CERTIFICATE,
	ssl_key_file: DATABASE_TLS_PATHS.KEY,
} as const;

const TLS_CONNECTION_OPTIONS = { sslmode: 'require' } as const;

const HEALTH_SCRIPT =
	'pg_isready -h 127.0.0.1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"';

const PASSWORD_SCRIPT = `exec >/dev/null 2>&1
query() {
	printf '%s' "$2" | PGPASSWORD="$1" psql -X -w -q -v ON_ERROR_STOP=1 -U "$DATABASE_ACCOUNT" -d postgres
}
pg_isready || exit ${DATABASE_PASSWORD_EXIT.UNREACHABLE}
query "$CURRENT_PASSWORD" "$STATEMENT" && exit ${DATABASE_PASSWORD_EXIT.APPLIED}
query "$NEXT_PASSWORD" "$STATEMENT" && exit ${DATABASE_PASSWORD_EXIT.APPLIED}
query "$CURRENT_PASSWORD" 'SELECT 1' && exit ${DATABASE_PASSWORD_EXIT.KEPT}
exit ${DATABASE_PASSWORD_EXIT.REJECTED}`;

export const POSTGRES_ENGINE: DatabaseEngineDefinition = {
	dataPath: '/var/lib/postgresql',
	dataPathVariable: 'PGDATA',
	versionVariable: 'PG_MAJOR',
	healthCheck: {
		probe: { kind: 'exec', command: shellCommand(HEALTH_SCRIPT) },
		intervalSeconds: 15,
		timeoutSeconds: 5,
		retries: 5,
		startIntervalSeconds: 2,
	},
	stopGracePeriodSeconds: 30,
	tls: {
		port: DATABASE_ENGINE_PROFILES[DatabaseEngine.POSTGRES].port,
		launchers: [DATABASE_IMAGE_ENTRYPOINT, SERVER_PROGRAM],
	},
	runtime: ({ databaseName, databaseUser }, { password }, tls) => ({
		env: {
			POSTGRES_DB: databaseName ?? '',
			POSTGRES_USER: databaseUser,
			POSTGRES_PASSWORD: password,
		},
		...(tls
			? {
					launch: databaseLaunch(SERVER_USER, SERVER_PROGRAM, [
						SERVER_KEY_FILE,
					]),
					arguments: Object.entries(TLS_SETTINGS).flatMap(
						([setting, value]) => [SERVER_SETTING, `${setting}=${value}`]
					),
				}
			: {}),
	}),
	connectionUrl: (
		{ databaseName, databaseUser },
		{ password },
		endpoint,
		tls
	) =>
		connectionUrl({
			scheme: 'postgresql',
			user: databaseUser,
			password,
			endpoint,
			path: databaseName ?? '',
			query: tls ? TLS_CONNECTION_OPTIONS : {},
		}),
	upgradeBlocker: (from, to) =>
		from.major === to.major
			? null
			: (downgradeBlocker(from, to) ??
				`PostgreSQL ${to.major} cannot open data written by version ${formatDatabaseVersion(from)}. Dump the data and restore it into a new PostgreSQL ${to.major} database, or go back to an image of version ${from.major}.`),
	changePassword: ({ databaseUser, secrets, next }) => ({
		command: shellCommand(PASSWORD_SCRIPT),
		env: {
			DATABASE_ACCOUNT: databaseUser,
			CURRENT_PASSWORD: secrets.password,
			NEXT_PASSWORD: next,
			STATEMENT: `ALTER ROLE "${databaseUser}" PASSWORD '${scramVerifier(next)}'`,
		},
	}),
};
