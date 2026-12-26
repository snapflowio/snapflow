/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	DATABASE_IMAGE_ENTRYPOINT,
	DATABASE_PRIVATE_DIRECTORY,
} from '../constants/database-launch.constants';
import { DATABASE_TLS_PATHS } from '../constants/database-tls.constants';
import type { DatabaseEngineDefinition } from '../types/database-engine.types';
import { connectionUrl } from '../utils/connection-url.util';
import {
	type DatabaseOwnedFile,
	databaseLaunch,
	SERVER_KEY_FILE,
	shellLines,
} from '../utils/database-launch.util';
import { downgradeBlocker } from '../utils/database-version.util';
import { shellCommand } from '../utils/shell-command.util';

const DATA_PATH = '/data';

const SERVER_USER = 'redis';
const SERVER_PROGRAM = 'redis-server';

const TLS_PORT = 6380;

const TLS_SCHEME = 'rediss';
const PLAIN_SCHEME = 'redis';

const CONFIGURATION_PATH = `${DATABASE_PRIVATE_DIRECTORY}/redis.conf`;

const INCLUDE_CONFIGURATION = ['--include', CONFIGURATION_PATH];

const TLS_CONFIGURATION = [
	`tls-port ${TLS_PORT}`,
	`tls-cert-file ${DATABASE_TLS_PATHS.CERTIFICATE}`,
	`tls-key-file ${DATABASE_TLS_PATHS.KEY}`,
	`tls-ca-cert-file ${DATABASE_TLS_PATHS.CERTIFICATE_AUTHORITY}`,
	'tls-auth-clients no',
];

const ESCAPED_PASSWORD = `$(printf '%s' "$REDIS_PASSWORD" | sed 's/[\\\\"]/\\\\&/g')`;

function configurationFile(tls: boolean): DatabaseOwnedFile {
	return {
		path: CONFIGURATION_PATH,
		write: `{ ${shellLines([`dir ${DATA_PATH}`, 'appendonly yes', ...(tls ? TLS_CONFIGURATION : [])])}; printf 'requirepass "%s"\\n' "${ESCAPED_PASSWORD}"; }`,
	};
}

const HEALTH_SCRIPT = `case "$(redis-cli -h 127.0.0.1 ping 2>&1)" in
	PONG | NOAUTH*) exit 0 ;;
	*) exit 1 ;;
esac`;

export const REDIS_ENGINE: DatabaseEngineDefinition = {
	dataPath: DATA_PATH,
	dataPathVariable: null,
	versionVariable: 'REDIS_VERSION',
	healthCheck: {
		probe: { kind: 'exec', command: shellCommand(HEALTH_SCRIPT) },
		intervalSeconds: 15,
		timeoutSeconds: 5,
		retries: 5,
		startIntervalSeconds: 2,
	},
	stopGracePeriodSeconds: 30,
	tls: {
		port: TLS_PORT,
		launchers: [DATABASE_IMAGE_ENTRYPOINT, SERVER_PROGRAM],
	},
	runtime: (_database, { password }, tls) => ({
		env: { REDIS_PASSWORD: password },
		launch: databaseLaunch(SERVER_USER, SERVER_PROGRAM, [
			...(tls ? [SERVER_KEY_FILE] : []),
			configurationFile(tls),
		]),
		arguments: INCLUDE_CONFIGURATION,
	}),
	connectionUrl: ({ databaseUser }, { password }, endpoint, tls) =>
		connectionUrl({
			scheme: tls ? TLS_SCHEME : PLAIN_SCHEME,
			user: databaseUser,
			password,
			endpoint,
		}),
	upgradeBlocker: downgradeBlocker,
	changePassword: null,
};
