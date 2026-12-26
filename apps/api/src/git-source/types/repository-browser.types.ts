/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { RepositoryEntryType } from '@snapflow/schemas/service/enums/repository-entry-type.enum';
import type { RepositoryFileUnavailable } from '@snapflow/schemas/service/enums/repository-file-unavailable.enum';
import type { GitDirectory } from '../../git-provider/types/git-contents.types';
import type { OpenedServicePatch } from '../../service/types/service-patch.types';

export interface RepositoryFile {
	type: RepositoryEntryType;
	size: number | null;
	content: Buffer | null;
}

export interface BrowsedDirectory extends GitDirectory {
	commit: string;
	path: string;
}

export interface BrowsedFile {
	commit: string | null;
	path: string;
	size: number | null;
	content: string | null;
	unavailable: RepositoryFileUnavailable | null;
	patch: OpenedServicePatch | null;
}
