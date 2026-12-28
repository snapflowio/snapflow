/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { DatabaseEngine } from '@snapflow/api-client';

interface EngineGuide {
	argumentsPlaceholder: string;
	versionRule: string;
	passwordChangeRestarts: boolean;
}

const PASSWORD_CHANGED_LIVE =
	'The password changes inside the running database, without a restart. Open connections stay open. Services that still use the old password fail the next time they connect.';
const PASSWORD_CHANGED_BY_RESTART =
	'The database restarts to apply the new password. Open connections drop, and services that still use the old password cannot connect again.';
const PASSWORD_STORED_ONLY =
	'This database has never been deployed. The password is saved and used by the first deployment.';

export const ENGINE_GUIDE: Readonly<Record<DatabaseEngine, EngineGuide>> = {
	[DatabaseEngine.Postgres]: {
		argumentsPlaceholder: '-c max_connections=200',
		versionRule:
			'PostgreSQL cannot open data written by another major version, so a deployment with another major version is refused. Dump the data and restore it into a new database instead.',
		passwordChangeRestarts: false,
	},
	[DatabaseEngine.Mysql]: {
		argumentsPlaceholder: '--max-connections=200',
		versionRule:
			'MySQL upgrades its data one release series at a time and never goes back. A deployment that skips a series or downgrades is refused.',
		passwordChangeRestarts: false,
	},
	[DatabaseEngine.Mariadb]: {
		argumentsPlaceholder: '--max-connections=200',
		versionRule:
			'MariaDB upgrades its data in place and never goes back. A deployment with an older version is refused.',
		passwordChangeRestarts: false,
	},
	[DatabaseEngine.Mongo]: {
		argumentsPlaceholder: '--wiredTigerCacheSizeGB 1',
		versionRule:
			'MongoDB upgrades its data one major version at a time and never goes back. A deployment that skips a version or downgrades is refused.',
		passwordChangeRestarts: false,
	},
	[DatabaseEngine.Redis]: {
		argumentsPlaceholder: '--maxmemory-policy allkeys-lru',
		versionRule:
			'Redis upgrades its data in place and never goes back. A deployment with an older version is refused.',
		passwordChangeRestarts: true,
	},
	[DatabaseEngine.Libsql]: {
		argumentsPlaceholder: '--max-log-size 200',
		versionRule:
			'A libSQL image does not report its version, so Snapflow cannot check whether it opens the existing data. Read the release notes before you change it.',
		passwordChangeRestarts: true,
	},
};

export function passwordChangeEffect(
	engine: DatabaseEngine,
	deployed: boolean
): string {
	if (!deployed) return PASSWORD_STORED_ONLY;
	return ENGINE_GUIDE[engine].passwordChangeRestarts
		? PASSWORD_CHANGED_BY_RESTART
		: PASSWORD_CHANGED_LIVE;
}
