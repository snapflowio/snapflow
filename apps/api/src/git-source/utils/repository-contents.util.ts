/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { REPOSITORY_BROWSE_LIMITS } from '@snapflow/schemas/service/constants/repository-browse.constants';
import { RepositoryEntryType } from '@snapflow/schemas/service/enums/repository-entry-type.enum';
import { REPOSITORY_BROWSE } from '../constants/git-fetch.constants';
import type { RepositoryContents } from '../schemas/repository-contents.schema';
import type { GitWorkspace } from '../types/git-fetch.types';

interface TreeEntry {
	path: string;
	type: RepositoryEntryType;
	object: string;
}

const ENTRY = /^(?<mode>\d{6}) \w+ (?<object>[a-f\d]+)\t(?<path>.+)$/s;
const ENTRY_TYPES: ReadonlyMap<string, RepositoryEntryType> = new Map([
	['040000', RepositoryEntryType.DIRECTORY],
	['120000', RepositoryEntryType.SYMLINK],
	['160000', RepositoryEntryType.SUBMODULE],
]);
const CONTENT_ENCODING = 'base64';

export async function readRepository(
	workspace: GitWorkspace,
	commit: string,
	filePath: string | undefined
): Promise<RepositoryContents> {
	if (filePath) return readRepositoryFile(workspace, commit, filePath);
	const entries = await treeEntries(workspace, ['-r', '-t', commit]);
	return {
		tree: {
			entries: entries
				.slice(0, REPOSITORY_BROWSE.MAXIMUM_ENTRIES)
				.map(({ path, type }) => ({ path, type })),
			truncated: entries.length > REPOSITORY_BROWSE.MAXIMUM_ENTRIES,
		},
	};
}

async function readRepositoryFile(
	workspace: GitWorkspace,
	commit: string,
	filePath: string
): Promise<RepositoryContents> {
	const [entry] = await treeEntries(workspace, [commit, '--', filePath]);
	if (entry?.path !== filePath) return {};
	const { type, object } = entry;
	if (type !== RepositoryEntryType.FILE) {
		return { file: { type, size: 0, content: null } };
	}
	const size = Number(await workspace.git(['cat-file', '-s', object]));
	const content =
		size > REPOSITORY_BROWSE_LIMITS.MAXIMUM_FILE_BYTES
			? null
			: await workspace.git(['cat-file', 'blob', object]);
	return {
		file: {
			type,
			size,
			content: content?.toString(CONTENT_ENCODING) ?? null,
		},
	};
}

async function treeEntries(
	{ git }: GitWorkspace,
	selection: readonly string[]
): Promise<TreeEntry[]> {
	const output = await git(['ls-tree', '-z', ...selection]);
	return output
		.toString()
		.split('\0')
		.flatMap((line) => {
			const { mode, object, path } = ENTRY.exec(line)?.groups ?? {};
			if (!(mode && object && path)) return [];
			const type = ENTRY_TYPES.get(mode) ?? RepositoryEntryType.FILE;
			return [{ path, type, object }];
		});
}
