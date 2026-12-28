/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { relative, resolve } from 'node:path';

export const DOCS_ROOT = resolve(import.meta.dirname, '../..');
export const REPO_ROOT = resolve(DOCS_ROOT, '../..');
export const CONTENT_DOCS_DIRECTORY = resolve(DOCS_ROOT, 'src/content/docs');
export const SNIPPETS_DIRECTORY = resolve(DOCS_ROOT, 'snippets');

export function repoPath(path: string): string {
	return relative(REPO_ROOT, path);
}
