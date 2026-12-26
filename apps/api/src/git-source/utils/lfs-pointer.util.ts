/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { GIT_LFS } from '../constants/git-fetch.constants';
import { type LfsPointer, lfsPointerSchema } from '../schemas/git-lfs.schema';
import type { GitWorkspace } from '../types/git-fetch.types';

export interface LfsFile extends LfsPointer {
	path: string;
	mode: number;
}

interface IndexEntry {
	mode: string;
	path: string;
}

const SUBMODULE_MODE = '160000';
const FILE_MODES: ReadonlySet<string> = new Set(['100644', '100755']);
const INDEX_ENTRY = /^(?<mode>\d{6}) [a-f\d]+ \d\t(?<path>.+)$/s;
const POINTER =
	/^version https:\/\/git-lfs\.github\.com\/spec\/v1\n(?:ext-.+\n)*oid sha256:(?<oid>[a-f\d]+)\nsize (?<size>\d+)\n?$/;

export async function lfsRepositories(
	workspace: GitWorkspace
): Promise<string[]> {
	const repositories: string[] = [];
	const pending = [workspace.tree];
	for (let path = pending.pop(); path; path = pending.pop()) {
		const root = path;
		repositories.push(root);
		for (const entry of await indexEntries(workspace, root, '.')) {
			const submodule = join(root, entry.path);
			if (
				entry.mode === SUBMODULE_MODE &&
				(await stat(join(submodule, '.git'), { throwIfNoEntry: false }))
			) {
				pending.push(submodule);
			}
		}
	}
	return repositories;
}

export async function lfsFiles(
	workspace: GitWorkspace,
	repository: string
): Promise<LfsFile[]> {
	const files: LfsFile[] = [];
	const entries = await indexEntries(
		workspace,
		repository,
		':(top,attr:filter=lfs)'
	);
	for (const entry of entries) {
		if (!FILE_MODES.has(entry.mode)) continue;
		const path = join(repository, entry.path);
		const { size, mode } = await stat(path);
		if (size > GIT_LFS.MAXIMUM_POINTER_BYTES) continue;
		const pointer = lfsPointerSchema.safeParse(
			POINTER.exec(await readFile(path, 'utf8'))?.groups
		);
		if (pointer.success) files.push({ ...pointer.data, path, mode });
	}
	return files;
}

async function indexEntries(
	{ git }: GitWorkspace,
	repository: string,
	pathspec: string
): Promise<IndexEntry[]> {
	const output = await git(
		['ls-files', '--stage', '-z', '--', pathspec],
		repository
	);
	return output
		.toString()
		.split('\0')
		.flatMap((line) => {
			const { mode, path } = INDEX_ENTRY.exec(line)?.groups ?? {};
			return mode && path ? [{ mode, path }] : [];
		});
}
