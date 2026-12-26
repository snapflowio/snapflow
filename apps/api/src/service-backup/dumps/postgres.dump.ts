/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { parseDatabaseVersion } from '../../database/utils/database-version.util';
import {
	DATABASE_NOT_EMPTY_EXIT,
	DATABASE_UNCHANGED_NOTE,
} from '../constants/service-backup.constants';
import { DumpFormat } from '../enums/dump-format.enum';
import { SERVICE_BACKUP_ERRORS } from '../exceptions/service-backup.exception';
import type { DatabaseDumpDefinition } from '../types/database-dump.types';
import {
	isPostgresArchive,
	postgresArchiveServerVersion,
} from '../utils/postgres-archive.util';
import { scriptCommand } from '../utils/script-command.util';
import { sqlDumpSource, sqlText } from '../utils/sql-dump.util';

const EXPECTED_DUMP =
	'a pg_dump file of one PostgreSQL database in the custom (-Fc) or plain format';
const CLUSTER_DUMP = /^-- PostgreSQL database cluster dump$/m;
const DUMP_HEADER = /^-- PostgreSQL database dump$/m;
const DUMP_TRAILER = 'PostgreSQL database dump complete';
const SERVER_VERSION = /^-- Dumped from database version (?<version>\S+)/m;

const USER_RELATIONS_SQL = `SELECT count(*) FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE c.relkind IN ('r', 'p', 'v', 'm', 'S', 'f')
	AND n.nspname !~ '^pg_' AND n.nspname <> 'information_schema'
	AND NOT EXISTS (
		SELECT 1 FROM pg_depend d
		WHERE d.classid = 'pg_class'::regclass AND d.objid = c.oid AND d.deptype = 'e'
	)`;

const EMPTY_DATABASE_SQL = `DO $reset$
DECLARE name text;
BEGIN
	FOR name IN SELECT extname FROM pg_extension WHERE extname <> 'plpgsql' LOOP
		EXECUTE format('DROP EXTENSION IF EXISTS %I CASCADE', name);
	END LOOP;
	FOR name IN SELECT nspname FROM pg_namespace
		WHERE nspname !~ '^pg_' AND nspname <> 'information_schema' LOOP
		EXECUTE format('DROP SCHEMA IF EXISTS %I CASCADE', name);
	END LOOP;
	PERFORM lo_unlink(oid) FROM pg_largeobject_metadata;
	CREATE SCHEMA public;
	GRANT USAGE ON SCHEMA public TO PUBLIC;
END
$reset$`;

const PREPARE_SCRIPT = `set -eu
database=$1 replace=$2 relations_sql=$3 empty_sql=$4
export PGHOST=127.0.0.1 PGUSER="$5"
query() {
	psql -X -w -tAq -v ON_ERROR_STOP=1 "$@" </dev/null
}
unchanged() {
	echo '${DATABASE_UNCHANGED_NOTE}' >&2
	exit "$1"
}
exists=$(query -d postgres -c "SELECT 1 FROM pg_database WHERE datname = '$database'") || unchanged 1
if [ -z "$exists" ]; then
	createdb -w "$database" </dev/null || unchanged 1
fi
if [ "$replace" != true ]; then
	relations=$(query -d "$database" -c "$relations_sql") || unchanged 1
	if [ "$relations" != 0 ]; then
		echo "The database $database already holds data. Choose to replace it, or use another database." >&2
		unchanged ${DATABASE_NOT_EMPTY_EXIT}
	fi
	empty_sql='SELECT 1'
fi`;

const ABORT_LOAD = `printf '\\n\\\\.\\nDO $$ BEGIN RAISE EXCEPTION $m$The dump could not be read$m$; END $$;\\n'`;

const LOAD_SQL = `psql -X -w -q -v ON_ERROR_STOP=1 --single-transaction -o /dev/null -c "$empty_sql" -f - -d "$database"`;

const WITHOUT_ROLES_AWK = `function scan(line,   rest, stop) {
	rest = line
	while (rest != "") {
		if (quote == "") {
			if (!match(rest, /--|['"]|\\$([A-Za-z_][A-Za-z_0-9]*)?\\$/)) return
			if (substr(rest, RSTART, 2) == "--") return
			if (RSTART > 1 && substr(rest, RSTART, 1) == "$" && substr(rest, RSTART - 1, 1) ~ /[A-Za-z0-9_$]/) {
				rest = substr(rest, RSTART + 1)
				continue
			}
			quote = substr(rest, RSTART, RLENGTH)
			rest = substr(rest, RSTART + RLENGTH)
		} else {
			stop = index(rest, quote)
			if (!stop) return
			rest = substr(rest, stop + length(quote))
			quote = ""
		}
	}
}
copy { if ($0 == "\\\\.") copy = 0; print; next }
{ statement = quote == ""; scan($0) }
statement && /^-- (Data for )?Name: .*; Type: / {
	data = /^-- Data for /
	acl = /; Type: (DEFAULT )?ACL;/
	database = /; Type: DATABASE( PROPERTIES)?;/ || /^-- Name: DATABASE .*; Type: (COMMENT|SECURITY LABEL);/
}
database { next }
statement && /^COPY .* FROM stdin;$/ { copy = 1; print; next }
statement && !data && /^DROP DATABASE / { next }
statement && !data && /^\\\\connect / { next }
statement && !data && /^ALTER [A-Z ]+ .* OWNER TO ("[^"]+"|[^ ";]+);$/ { next }
statement && acl && /^(GRANT|REVOKE|ALTER DEFAULT PRIVILEGES) .*;$/ { next }
{ print }`;

const RESTORE_SCRIPT: Readonly<Record<DumpFormat, string>> = {
	[DumpFormat.ARCHIVE]: `${PREPARE_SCRIPT}
{ pg_restore --no-owner --no-acl --clean --if-exists --single-transaction -f /dev/stdout || ${ABORT_LOAD}; } |
	${LOAD_SQL}`,
	[DumpFormat.SQL]: `${PREPARE_SCRIPT}
{ LC_ALL=C awk "$6" || ${ABORT_LOAD}; } |
	${LOAD_SQL}`,
};

export const POSTGRES_DUMP: DatabaseDumpDefinition = {
	label: 'PostgreSQL',
	extension: 'sql.gz',
	nativeFormat: DumpFormat.ARCHIVE,
	comparesMinorVersion: false,
	failedRestoreNote:
		'The restore runs in one transaction, so the database was not changed. The exception is an SQL file with its own COMMIT, such as a plain dump with large objects: it can leave the database partly restored.',
	dump: ({ databaseName, databaseUser, secrets }) => ({
		command: [
			'pg_dump',
			'--format=custom',
			'--compress=0',
			'--no-acl',
			'--no-owner',
			'--no-password',
			'--host=127.0.0.1',
			`--username=${databaseUser}`,
			databaseName,
		],
		env: { PGPASSWORD: secrets.password },
	}),
	restore: ({
		format,
		databaseName,
		databaseUser,
		secrets,
		replaceExisting,
	}) => ({
		command: scriptCommand(RESTORE_SCRIPT[format], [
			databaseName,
			String(replaceExisting),
			USER_RELATIONS_SQL,
			EMPTY_DATABASE_SQL,
			databaseUser,
			WITHOUT_ROLES_AWK,
		]),
		env: { PGPASSWORD: secrets.password },
	}),
	readHeader: ({ start, end }) => {
		if (isPostgresArchive(start)) {
			const version = postgresArchiveServerVersion(start);
			return {
				format: DumpFormat.ARCHIVE,
				version: version ? parseDatabaseVersion(version) : null,
			};
		}
		const text = sqlText(start);
		const source = text && sqlDumpSource(text);
		if (!text || (source && source !== 'POSTGRES')) {
			throw SERVICE_BACKUP_ERRORS.dumpFormat(EXPECTED_DUMP);
		}
		if (CLUSTER_DUMP.test(text)) {
			throw SERVICE_BACKUP_ERRORS.dumpSeveralDatabases(
				'pg_dumpall files cannot be restored into one database. Use pg_dump for the database you need.'
			);
		}
		if (DUMP_HEADER.test(text) && end && !end.includes(DUMP_TRAILER)) {
			throw SERVICE_BACKUP_ERRORS.dumpTruncated();
		}
		const version = SERVER_VERSION.exec(text)?.groups?.version;
		return {
			format: DumpFormat.SQL,
			version: version ? parseDatabaseVersion(version) : null,
		};
	},
};
