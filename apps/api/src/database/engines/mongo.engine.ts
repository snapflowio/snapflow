/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import {
	DATABASE_ENGINE_PROFILES,
	MONGO_REPLICA_SET_NAME,
} from '@snapflow/schemas/database/constants/database-engine.constants';
import { DatabaseEngine } from '@snapflow/schemas/database/enums/database-engine.enum';
import {
	DATABASE_IMAGE_ENTRYPOINT,
	DATABASE_PRIVATE_DIRECTORY,
} from '../constants/database-launch.constants';
import { DATABASE_PASSWORD_EXIT } from '../constants/database-password.constants';
import { DATABASE_TLS_PATHS } from '../constants/database-tls.constants';
import type { DatabaseEngineDefinition } from '../types/database-engine.types';
import { connectionUrl } from '../utils/connection-url.util';
import {
	type DatabaseOwnedFile,
	databaseLaunch,
} from '../utils/database-launch.util';
import {
	downgradeBlocker,
	formatDatabaseVersion,
} from '../utils/database-version.util';
import { shellCommand } from '../utils/shell-command.util';

const { port: MONGO_PORT } = DATABASE_ENGINE_PROFILES[DatabaseEngine.MONGO];

const CONNECTION_OPTIONS = {
	authSource: 'admin',
	directConnection: 'true',
} as const;

const TLS_CONNECTION_OPTIONS = {
	tls: 'true',
	tlsAllowInvalidHostnames: 'true',
} as const;

const SERVER_USER = 'mongodb';
const SERVER_PROGRAM = 'mongod';

const TLS_KEY_FILE: DatabaseOwnedFile = {
	path: DATABASE_TLS_PATHS.CERTIFICATE_AND_KEY,
	write: `cat ${DATABASE_TLS_PATHS.CERTIFICATE} ${DATABASE_TLS_PATHS.MOUNTED_KEY}`,
};

const REPLICA_SET_KEY_BYTES = 756;

const REPLICA_SET_KEY_FILE: DatabaseOwnedFile = {
	path: `${DATABASE_PRIVATE_DIRECTORY}/replica-set.key`,
	write: `head -c ${REPLICA_SET_KEY_BYTES} /dev/urandom | base64 | tr -d '\\n'`,
};

const REPLICA_SET_ARGUMENTS = [
	'--replSet',
	MONGO_REPLICA_SET_NAME,
	'--keyFile',
	REPLICA_SET_KEY_FILE.path,
];

const TLS_ARGUMENTS = [
	'--tlsMode',
	'preferTLS',
	'--tlsCertificateKeyFile',
	DATABASE_TLS_PATHS.CERTIFICATE_AND_KEY,
	'--tlsCAFile',
	DATABASE_TLS_PATHS.CERTIFICATE_AUTHORITY,
	'--tlsAllowConnectionsWithoutCertificates',
];

const REPLICA_SET_START_SECONDS = 110;
const REPLICA_SET_HOOK_SECONDS = 120;

const SERVER_SELECTION_SECONDS = 3;

const SHELL_OPTIONS = `directConnection=true&serverSelectionTimeoutMS=${SERVER_SELECTION_SECONDS * MILLISECONDS_PER_SECOND}`;

const PUBLIC_ADDRESS = `$(hostname -i | cut -d ' ' -f 1)`;

function mongoShell(connection: string, script: string): string {
	return `home=$(mktemp -d)
HOME="$home" mongosh --quiet --norc ${connection} --eval '${script}'
status=$?
rm -rf "$home"
exit "$status"`;
}

const HEALTH_SCRIPT = mongoShell(
	`"mongodb://${PUBLIC_ADDRESS}:${MONGO_PORT}/?${SHELL_OPTIONS}"`,
	'quit(db.hello().isWritablePrimary ? 0 : 1)'
);

const REPLICA_SET_START = `export ADDRESS="${PUBLIC_ADDRESS}"
${mongoShell(
	'--nodb',
	`const deadline = Date.now() + ${REPLICA_SET_START_SECONDS * MILLISECONDS_PER_SECOND};
const uri = "mongodb://" + process.env.ADDRESS + ":${MONGO_PORT}/?${SHELL_OPTIONS}";
const started = () => {
	try {
		const admin = new Mongo(uri).getDB("admin");
		if (admin.hello().setName) return true;
		admin.auth(process.env.MONGO_INITDB_ROOT_USERNAME, process.env.MONGO_INITDB_ROOT_PASSWORD);
		const members = [{ _id: 0, host: "localhost:${MONGO_PORT}" }];
		admin.adminCommand({ replSetInitiate: { _id: "${MONGO_REPLICA_SET_NAME}", members } });
		return true;
	} catch (error) {
		return false;
	}
};
let done = started();
while (!done && Date.now() < deadline) {
	sleep(${MILLISECONDS_PER_SECOND});
	done = started();
}
quit(done ? 0 : 1);`
)}`;

const PASSWORD_SCRIPT = `exec >/dev/null 2>&1
${mongoShell(
	'--nodb',
	`const uri = "mongodb://127.0.0.1:${MONGO_PORT}/?${SHELL_OPTIONS}";
const { DATABASE_ACCOUNT: user, CURRENT_PASSWORD: current, NEXT_PASSWORD: next } = process.env;
const login = (password) => {
	try {
		const admin = new Mongo(uri).getDB("admin");
		admin.auth(user, password);
		return admin;
	} catch (error) {
		return null;
	}
};
try {
	new Mongo(uri).getDB("admin").hello();
} catch (error) {
	quit(${DATABASE_PASSWORD_EXIT.UNREACHABLE});
}
if (login(next)) quit(${DATABASE_PASSWORD_EXIT.APPLIED});
const admin = login(current);
if (!admin) quit(${DATABASE_PASSWORD_EXIT.REJECTED});
try {
	admin.updateUser(user, { pwd: next });
} catch (error) {
	print("refused");
}
quit(login(next) ? ${DATABASE_PASSWORD_EXIT.APPLIED} : ${DATABASE_PASSWORD_EXIT.KEPT});`
)}`;

export const MONGO_ENGINE: DatabaseEngineDefinition = {
	dataPath: '/data/db',
	dataPathVariable: null,
	versionVariable: 'MONGO_VERSION',
	healthCheck: {
		probe: { kind: 'exec', command: shellCommand(HEALTH_SCRIPT) },
		intervalSeconds: 30,
		timeoutSeconds: 10,
		retries: 5,
		startIntervalSeconds: 5,
	},
	stopGracePeriodSeconds: 60,
	tls: {
		port: MONGO_PORT,
		launchers: [DATABASE_IMAGE_ENTRYPOINT, SERVER_PROGRAM],
	},
	runtime: ({ databaseUser, replicaSets }, { password }, tls) => {
		const files = [
			...(replicaSets ? [REPLICA_SET_KEY_FILE] : []),
			...(tls ? [TLS_KEY_FILE] : []),
		];
		return {
			env: {
				MONGO_INITDB_ROOT_USERNAME: databaseUser,
				MONGO_INITDB_ROOT_PASSWORD: password,
			},
			...(files.length > 0
				? {
						launch: databaseLaunch(SERVER_USER, SERVER_PROGRAM, files),
						arguments: [
							...(replicaSets ? REPLICA_SET_ARGUMENTS : []),
							...(tls ? TLS_ARGUMENTS : []),
						],
					}
				: {}),
			...(replicaSets
				? {
						postStart: {
							action: {
								kind: 'exec',
								command: shellCommand(REPLICA_SET_START),
							},
							timeoutSeconds: REPLICA_SET_HOOK_SECONDS,
						},
					}
				: {}),
		};
	},
	connectionUrl: ({ databaseUser }, { password }, endpoint, tls) =>
		connectionUrl({
			scheme: 'mongodb',
			user: databaseUser,
			password,
			endpoint,
			query: tls
				? { ...CONNECTION_OPTIONS, ...TLS_CONNECTION_OPTIONS }
				: CONNECTION_OPTIONS,
		}),
	upgradeBlocker: (from, to) =>
		downgradeBlocker(from, to) ??
		(to.major - from.major > 1
			? `MongoDB cannot upgrade from ${formatDatabaseVersion(from)} to ${formatDatabaseVersion(to)} in one step. Deploy version ${from.major + 1} first.`
			: null),
	changePassword: ({ databaseUser, secrets, next }) => ({
		command: shellCommand(PASSWORD_SCRIPT),
		env: {
			DATABASE_ACCOUNT: databaseUser,
			CURRENT_PASSWORD: secrets.password,
			NEXT_PASSWORD: next,
		},
	}),
};
