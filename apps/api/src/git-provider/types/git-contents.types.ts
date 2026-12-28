/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { RepositoryEntryType } from '@snapflow/schemas/service/enums/repository-entry-type.enum';

export interface GitDirectoryEntry {
	name: string;
	type: RepositoryEntryType;
	size: number | null;
}

export interface GitDirectory {
	entries: GitDirectoryEntry[];
	truncated: boolean;
}

export interface GitFile {
	content: Buffer | null;
}
