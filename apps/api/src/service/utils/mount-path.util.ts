/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { posix } from 'node:path';

const NULL_CHARACTER = '\0';
const CURRENT_DIRECTORY = '.';
const PARENT_DIRECTORY = '..';
const LEADING_SEPARATORS = /^\/+/;

export function relativeMountFilePath(filePath: string): string {
	return filePath.replace(LEADING_SEPARATORS, '');
}

export function isValidMountFilePath(filePath: string): boolean {
	if (filePath.includes(NULL_CHARACTER) || posix.isAbsolute(filePath)) {
		return false;
	}
	const normalized = posix.normalize(filePath);
	return (
		normalized !== CURRENT_DIRECTORY &&
		normalized !== PARENT_DIRECTORY &&
		!normalized.startsWith(`${PARENT_DIRECTORY}${posix.sep}`)
	);
}

export function isAbsoluteMountPath(mountPath: string): boolean {
	return (
		posix.isAbsolute(mountPath) &&
		posix.normalize(mountPath) === mountPath &&
		!mountPath.endsWith(posix.sep)
	);
}

export function mountPathCovers(mountPath: string, path: string): boolean {
	return path === mountPath || path.startsWith(`${mountPath}${posix.sep}`);
}
