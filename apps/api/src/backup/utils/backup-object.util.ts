/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { RecurringBackup } from '../entities/recurring-backup.entity';

const KEY_SEPARATOR = '/';
const NAME_SEPARATOR = '-';
const EXTENSION_SEPARATOR = '.';
const EDGE_SLASHES = /^\/+|\/+$/g;
const TIME_PUNCTUATION = /[:.]/g;

export interface BackupObjectName {
	folder: string;
	appName: string;
	label: string;
	extension: string;
	createdAt: Date;
}

export function backupFolder(prefix: string, serviceAppName: string): string {
	const base = prefix.trim().replace(EDGE_SLASHES, '');
	return [...(base ? [base] : []), serviceAppName, ''].join(KEY_SEPARATOR);
}

export function backupObjectKey({
	folder,
	appName,
	label,
	extension,
	createdAt,
}: BackupObjectName): string {
	const name = [
		appName,
		label,
		createdAt.toISOString().replace(TIME_PUNCTUATION, NAME_SEPARATOR),
	]
		.filter(Boolean)
		.join(NAME_SEPARATOR);
	return `${folder}${name}${EXTENSION_SEPARATOR}${extension}`;
}

export function ownedFilePrefix(
	folder: string,
	appName: RecurringBackup['appName']
): string {
	return `${folder}${appName}${NAME_SEPARATOR}`;
}

export function isOwnedFile(prefix: string, objectKey: string): boolean {
	return (
		objectKey.startsWith(prefix) &&
		!objectKey.slice(prefix.length).includes(KEY_SEPARATOR)
	);
}

export function fileName(objectKey: string): string {
	return objectKey.slice(objectKey.lastIndexOf(KEY_SEPARATOR) + 1);
}

export function parentFolderName(objectKey: string): string | null {
	return objectKey.split(KEY_SEPARATOR).at(-2) ?? null;
}

export function splitFileSearch(search: string): {
	prefix: string;
	term: string;
} {
	const boundary = search.lastIndexOf(KEY_SEPARATOR) + 1;
	return { prefix: search.slice(0, boundary), term: search.slice(boundary) };
}
