/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import type { GitWorkspace, RemoteRepository } from '../types/git-fetch.types';

const SUBMODULE_UPDATE = ['submodule', 'update', '--init', '--recursive'];
const SUBMODULE_REPOSITORIES = join('.git', 'modules');

export async function fetchCommit(
	{ git, signal }: GitWorkspace,
	{ url, commit }: Pick<RemoteRepository, 'url' | 'commit'>,
	options: readonly string[] = []
): Promise<void> {
	await git(['init', '--quiet']);
	await git(['remote', 'add', 'origin', url]);
	try {
		await git([
			'fetch',
			'--quiet',
			'--no-tags',
			'--no-recurse-submodules',
			'--depth=1',
			...options,
			'origin',
			commit,
		]);
	} catch {
		signal.throwIfAborted();
		await git([
			'fetch',
			'--quiet',
			'--tags',
			'--no-recurse-submodules',
			...options,
			'origin',
			'+refs/heads/*:refs/remotes/origin/*',
		]);
	}
}

export async function checkOutCommit(
	{ git }: GitWorkspace,
	commit: string
): Promise<string> {
	await git(['checkout', '--quiet', '--detach', commit]);
	return (await git(['log', '-1', '--format=%B', commit])).toString();
}

export async function checkOutSubmodules({
	git,
	tree,
	signal,
}: GitWorkspace): Promise<void> {
	try {
		await git([...SUBMODULE_UPDATE, '--depth=1']);
	} catch {
		signal.throwIfAborted();
		await git(['submodule', 'deinit', '--quiet', '--all', '--force']);
		await rm(join(tree, SUBMODULE_REPOSITORIES), {
			recursive: true,
			force: true,
		});
		await git(SUBMODULE_UPDATE);
	}
}
