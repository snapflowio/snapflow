/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { FileInfo } from '@snapflow/toolbox-api-client';

export const ROOT_PATH = '/';
export const DEFAULT_DIRECTORY_MODE = '0755';

export type FilesystemNode = FileInfo & {
	id: string;
	path: string;
};

export const ROOT_NODE: FilesystemNode = {
	group: '',
	id: ROOT_PATH,
	isDir: true,
	modifiedAt: '',
	mode: DEFAULT_DIRECTORY_MODE,
	name: 'Root',
	owner: '',
	path: ROOT_PATH,
	permissions: DEFAULT_DIRECTORY_MODE,
	size: 0,
};

export function joinFilesystemPath(parentPath: string, name: string): string {
	return parentPath === ROOT_PATH ? `/${name}` : `${parentPath}/${name}`;
}

export function getFilesystemParentPath(path: string): string {
	const segments = path.split('/').filter(Boolean);
	return segments.length <= 1
		? ROOT_PATH
		: `/${segments.slice(0, -1).join('/')}`;
}

export function getFilesystemName(path: string): string {
	return path.split('/').filter(Boolean).at(-1) ?? ROOT_NODE.name;
}

export function getFilesystemAncestorPaths(path: string): string[] {
	const segments = path.split('/').filter(Boolean);
	return [
		ROOT_PATH,
		...[...segments.keys()].map(
			(index) => `/${segments.slice(0, index + 1).join('/')}`
		),
	];
}

export function toFilesystemNode(
	parentPath: string,
	file: FileInfo
): FilesystemNode {
	const path = joinFilesystemPath(parentPath, file.name);
	return { ...file, id: path, path };
}

export function toFallbackFilesystemNode(path: string): FilesystemNode {
	if (path === ROOT_PATH) return ROOT_NODE;
	return {
		...ROOT_NODE,
		id: path,
		isDir: false,
		name: getFilesystemName(path),
		path,
	};
}

export function sortFilesystemEntries(
	entries: readonly FileInfo[]
): FileInfo[] {
	return [...entries].sort((left, right) => {
		if (left.isDir !== right.isDir) return left.isDir ? -1 : 1;
		return left.name.localeCompare(right.name);
	});
}

export function isSameOrDescendantPath(path: string, parent: string): boolean {
	return parent === ROOT_PATH
		? path.startsWith(ROOT_PATH)
		: path === parent || path.startsWith(`${parent}/`);
}
