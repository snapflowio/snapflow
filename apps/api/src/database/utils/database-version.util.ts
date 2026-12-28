/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { DatabaseVersion } from '../types/database-engine.types';

const PACKAGE_EPOCH = /^\d+:/;
const VERSION = /^(?<major>\d+)(?:\.(?<minor>\d+))?/;

export function parseDatabaseVersion(value: string): DatabaseVersion | null {
	const groups = VERSION.exec(value.replace(PACKAGE_EPOCH, ''))?.groups;
	return groups
		? {
				major: Number(groups.major),
				minor: groups.minor ? Number(groups.minor) : null,
			}
		: null;
}

export function formatDatabaseVersion({
	major,
	minor,
}: DatabaseVersion): string {
	return minor === null ? `${major}` : `${major}.${minor}`;
}

export function compareDatabaseVersions(
	left: DatabaseVersion,
	right: DatabaseVersion
): number {
	return left.major - right.major || (left.minor ?? 0) - (right.minor ?? 0);
}

export function downgradeBlocker(
	from: DatabaseVersion,
	to: DatabaseVersion
): string | null {
	return compareDatabaseVersions(to, from) < 0
		? `Version ${formatDatabaseVersion(to)} cannot read data last used by version ${formatDatabaseVersion(from)}. Use version ${formatDatabaseVersion(from)} or newer, or rebuild the database to start with empty data.`
		: null;
}
