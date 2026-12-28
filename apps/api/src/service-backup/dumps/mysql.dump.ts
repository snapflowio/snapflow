/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MYSQL_ROOT_USER } from '@snapflow/schemas/database/constants/database-engine.constants';
import { quotedMysqlText } from '../../database/engines/mysql.engine';
import { parseDatabaseVersion } from '../../database/utils/database-version.util';
import {
	DATABASE_NOT_EMPTY_EXIT,
	DATABASE_UNCHANGED_NOTE,
} from '../constants/service-backup.constants';
import { DumpFormat } from '../enums/dump-format.enum';
import { SERVICE_BACKUP_ERRORS } from '../exceptions/service-backup.exception';
import type {
	DatabaseDumpDefinition,
	DumpContent,
	DumpHeader,
	DumpRestore,
	DumpTarget,
} from '../types/database-dump.types';
import { scriptCommand } from '../utils/script-command.util';
import {
	type SqlDumpSource,
	sqlDumpSource,
	sqlText,
} from '../utils/sql-dump.util';

interface MysqlDumpTools {
	label: string;
	source: SqlDumpSource;
	client: string;
	dumpCommand: readonly string[];
}

const CONNECTION_OPTIONS = [
	'--host=127.0.0.1',
	'--max-allowed-packet=1G',
	'--default-character-set=utf8mb4',
] as const;

const DUMP_OPTIONS = [
	...CONNECTION_OPTIONS,
	'--single-transaction',
	'--quick',
	'--no-tablespaces',
	'--routines',
	'--events',
	'--triggers',
] as const;

const SERVER_VERSION = /^-- Server version\s+(?<version>\S+)/m;
const CURRENT_DATABASE = /^-- Current Database: (?<name>.+)$/gm;
const DUMP_TRAILER = '-- Dump completed';
const SEVERAL_DATABASES_STATEMENT = 'DUMP_HOLDS_MORE_THAN_ONE_DATABASE;';
const SEVERAL_DATABASES_HINT =
	'Dump the database you need on its own, without --databases or --all-databases.';

const DATABASE_STATEMENTS_FILTER = [
	'/^[[:space:]]*\\(\\/\\*![0-9]*[[:space:]]*\\)\\{0,1\\}\\(create\\|drop\\)[[:space:]]\\{1,\\}database[[:space:]][^;]*;[[:space:]]*$/Id',
	'/^[[:space:]]*use[[:space:]]\\{1,\\}\\(`.*`\\|[[:alnum:]_$]\\{1,\\}\\)[[:space:]]*;[[:space:]]*\\(\\(--[[:space:]]\\|#\\).*\\)\\{0,1\\}$/I{',
	'x',
	'/^$/{',
	'x',
	'h',
	'd',
	'}',
	'G',
	'/^\\(.*\\)\\n\\1$/{',
	's/\\n.*//',
	'x',
	'd',
	'}',
	`s/.*/${SEVERAL_DATABASES_STATEMENT}/`,
	'q',
	'}',
].join('\n');

function restoreScript(client: string): string {
	const connect = `${client} --user="$user" ${CONNECTION_OPTIONS.join(' ')}`;
	return `set -eu
database=$1 replace=$2 prepare_sql=$3 tables_sql=$4 filter=$5 user=$6 recreate_sql=$7
unchanged() {
	echo '${DATABASE_UNCHANGED_NOTE}' >&2
	exit "$1"
}
${connect} -e "$prepare_sql" </dev/null || unchanged 1
if [ "$replace" = true ]; then
	recreate=$(${connect} -N -B -e "$recreate_sql" </dev/null) || unchanged 1
	${connect} -e "$recreate" </dev/null
else
	tables=$(${connect} -N -B -e "$tables_sql" </dev/null) || unchanged 1
	if [ "$tables" != 0 ]; then
		echo "The database $database already holds data. Choose to replace it, or use another database." >&2
		unchanged ${DATABASE_NOT_EMPTY_EXIT}
	fi
fi
outcome=$(mktemp)
trap 'rm -f "$outcome"' EXIT
{
	LC_ALL=C sed "$filter"
	echo "$?" >"$outcome"
} | ${connect} --binary-mode "$database"
[ "$(cat "$outcome")" = 0 ]`;
}

function prepareSql({
	databaseName,
	databaseUser,
	secrets,
	grantAccess,
}: DumpRestore): string {
	const pattern = databaseName.replaceAll('_', '\\_');
	const grants =
		grantAccess &&
		secrets.rootPassword !== null &&
		databaseUser !== MYSQL_ROOT_USER;
	return [
		`CREATE DATABASE IF NOT EXISTS \`${databaseName}\``,
		...(grants
			? [
					`GRANT ALL PRIVILEGES ON \`${pattern}\`.* TO ${quotedMysqlText(databaseUser)}@'%'`,
				]
			: []),
	].join('; ');
}

function recreateSql(databaseName: string): string {
	return `SELECT CONCAT('DROP DATABASE \`${databaseName}\`; CREATE DATABASE \`${databaseName}\` CHARACTER SET ', default_character_set_name, ' COLLATE ', default_collation_name) FROM information_schema.schemata WHERE schema_name = '${databaseName}'`;
}

function connectionUser({ databaseUser, secrets }: DumpTarget): string {
	return secrets.rootPassword === null ? databaseUser : MYSQL_ROOT_USER;
}

function connection({ secrets }: DumpTarget): Record<string, string> {
	return { MYSQL_PWD: secrets.rootPassword ?? secrets.password };
}

function readHeader(
	{ label, source }: MysqlDumpTools,
	{ start, end }: DumpContent
): DumpHeader {
	const text = sqlText(start);
	const origin = text && sqlDumpSource(text);
	if (!text || (origin && origin !== source)) {
		throw SERVICE_BACKUP_ERRORS.dumpFormat(
			`an SQL dump of one ${label} database`
		);
	}
	const databases = new Set(
		Array.from(text.matchAll(CURRENT_DATABASE), ([line]) => line)
	);
	if (databases.size > 1) {
		throw SERVICE_BACKUP_ERRORS.dumpSeveralDatabases(SEVERAL_DATABASES_HINT);
	}
	if (origin && end && !end.includes(DUMP_TRAILER)) {
		throw SERVICE_BACKUP_ERRORS.dumpTruncated();
	}
	const version = SERVER_VERSION.exec(text)?.groups?.version;
	return {
		format: DumpFormat.SQL,
		version: version ? parseDatabaseVersion(version) : null,
	};
}

function mysqlDump(tools: MysqlDumpTools): DatabaseDumpDefinition {
	return {
		label: tools.label,
		extension: 'sql.gz',
		nativeFormat: DumpFormat.SQL,
		comparesMinorVersion: true,
		failedRestoreNote:
			'The restore stopped partway, so the database holds only a part of the file. If you chose to replace the data, the earlier data is already deleted. Restore again before you use the database.',
		dump: (target) => ({
			command: [
				...tools.dumpCommand,
				`--user=${connectionUser(target)}`,
				...DUMP_OPTIONS,
				target.databaseName,
			],
			env: connection(target),
		}),
		restore: (restore) => ({
			command: scriptCommand(restoreScript(tools.client), [
				restore.databaseName,
				String(restore.replaceExisting),
				prepareSql(restore),
				`SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = '${restore.databaseName}'`,
				DATABASE_STATEMENTS_FILTER,
				connectionUser(restore),
				recreateSql(restore.databaseName),
			]),
			env: connection(restore),
		}),
		readHeader: (content) => readHeader(tools, content),
	};
}

export const MYSQL_DUMP = mysqlDump({
	label: 'MySQL',
	source: 'MYSQL',
	client: 'mysql',
	dumpCommand: ['mysqldump', '--set-gtid-purged=OFF'],
});

export const MARIADB_DUMP = mysqlDump({
	label: 'MariaDB',
	source: 'MARIADB',
	client: 'mariadb',
	dumpCommand: ['mariadb-dump'],
});
