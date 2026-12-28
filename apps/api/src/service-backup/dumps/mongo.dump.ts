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
import { parseDatabaseVersion } from '../../database/utils/database-version.util';
import {
	DATABASE_NOT_EMPTY_EXIT,
	DATABASE_UNCHANGED_NOTE,
} from '../constants/service-backup.constants';
import { DumpFormat } from '../enums/dump-format.enum';
import { SERVICE_BACKUP_ERRORS } from '../exceptions/service-backup.exception';
import type {
	DatabaseDumpDefinition,
	DumpTarget,
} from '../types/database-dump.types';
import { readMongoArchive } from '../utils/mongo-archive.util';
import { scriptCommand } from '../utils/script-command.util';

const { port: MONGO_PORT, reservedDatabaseNames: SYSTEM_DATABASES } =
	DATABASE_ENGINE_PROFILES[DatabaseEngine.MONGO];

const CONNECTION_OPTIONS = `--host 127.0.0.1 --port ${MONGO_PORT} "$@"`;

const SYSTEM_NAMESPACES = SYSTEM_DATABASES.map(
	(name) => `--nsExclude '${name}.*'`
).join(' ');

const OPEN_DATABASE = `const admin = new Mongo(address).getDB("admin");
if (connection.user) admin.auth(connection.user, connection.password);
const database = admin.getSiblingDB(connection.database);`;

const COUNT_COLLECTIONS = 'print(database.getCollectionNames().length);';

const DROP_DATABASE =
	'if (!database.dropDatabase().ok) throw new Error("The database could not be emptied");';

const PREPARE_SCRIPT = `set -eu
database=$1 user=$2 replace=\${3:-}
umask 077
directory=$(mktemp -d)
trap 'rm -rf "$directory"' EXIT
printf '%s\\n' "$TOOLS_CONFIG" >"$directory/tools.yaml"
set --
if [ -n "$user" ]; then
	set -- --username="$user" --authenticationDatabase=admin
	if mongodump --help | grep -q -- --config; then
		set -- "$@" --config="$directory/tools.yaml"
	else
		set -- "$@" --password="$DATABASE_PASSWORD"
	fi
fi
shell=mongosh options='?directConnection=true'
command -v mongosh >/dev/null || shell=mongo options=
evaluate() {
	printf '%s\\n' "const address = \\"mongodb://127.0.0.1:${MONGO_PORT}/$options\\";" "const connection = $CONNECTION;" '${OPEN_DATABASE}' "$1" >"$directory/evaluate.js"
	HOME="$directory" "$shell" --quiet --norc --nodb "$directory/evaluate.js" </dev/null
}`;

const DUMP_SCRIPT = `${PREPARE_SCRIPT}
count=$(evaluate '${COUNT_COLLECTIONS}')
if [ "$count" = 0 ]; then
	echo "The database $database does not exist or has no collections" >&2
	exit 1
fi
mongodump ${CONNECTION_OPTIONS} --db "$database" --archive`;

const RESTORE_SCRIPT = `${PREPARE_SCRIPT}
unchanged() {
	echo '${DATABASE_UNCHANGED_NOTE}' >&2
	exit "$1"
}
if [ "$replace" = true ]; then
	evaluate '${DROP_DATABASE}' >/dev/null
else
	count=$(evaluate '${COUNT_COLLECTIONS}') || unchanged 1
	if [ "$count" != 0 ]; then
		echo "The database $database already holds data. Choose to replace it, or use another database." >&2
		unchanged ${DATABASE_NOT_EMPTY_EXIT}
	fi
fi
mongorestore ${CONNECTION_OPTIONS} --archive --drop --stopOnError ${SYSTEM_NAMESPACES} --nsFrom '$database$.$collection$' --nsTo "$database.\\$collection\\$"`;

function environment({
	databaseName,
	databaseUser,
	secrets,
}: DumpTarget): Record<string, string> {
	return {
		CONNECTION: JSON.stringify({
			database: databaseName,
			user: databaseUser,
			password: secrets.password,
		}),
		DATABASE_PASSWORD: secrets.password,
		TOOLS_CONFIG: `password: ${JSON.stringify(secrets.password)}`,
	};
}

export const MONGO_DUMP: DatabaseDumpDefinition = {
	label: 'MongoDB',
	extension: 'bson.gz',
	nativeFormat: DumpFormat.ARCHIVE,
	comparesMinorVersion: true,
	failedRestoreNote:
		'The restore stopped partway, so the database holds only a part of the file. If you chose to replace the data, the earlier data is already deleted. Restore again before you use the database.',
	dump: (target) => ({
		command: scriptCommand(DUMP_SCRIPT, [
			target.databaseName,
			target.databaseUser,
		]),
		env: environment(target),
	}),
	restore: (restore) => ({
		command: scriptCommand(RESTORE_SCRIPT, [
			restore.databaseName,
			restore.databaseUser,
			String(restore.replaceExisting),
		]),
		env: environment(restore),
	}),
	readHeader: ({ start }) => {
		const archive = readMongoArchive(start);
		if (!archive) {
			throw SERVICE_BACKUP_ERRORS.dumpFormat(
				'a mongodump file made with --archive'
			);
		}
		const databases = new Set(archive.databases);
		for (const name of SYSTEM_DATABASES) databases.delete(name);
		if (databases.size > 1) {
			throw SERVICE_BACKUP_ERRORS.dumpSeveralDatabases(
				'Dump the database you need on its own with --db.'
			);
		}
		return {
			format: DumpFormat.ARCHIVE,
			version: archive.serverVersion
				? parseDatabaseVersion(archive.serverVersion)
				: null,
		};
	},
};
