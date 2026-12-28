/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { GitSourceKind } from '../../git-provider/types/git-checkout.types';
import type { SaveGitSource } from '../../git-source/dto/git-source.dto';
import type { GitSourcedService } from '../../git-source/entities/git-sourced-service.entity';
import { activeGitSource } from '../../git-source/utils/git-source.util';
import { PROJECT_TRANSFER_WARNING } from '../constants/project-transfer.constants';

export function exportedGitSource(
	sourced: GitSourcedService,
	serviceName: string,
	warnings: string[]
): SaveGitSource | null {
	const source = activeGitSource(sourced);
	if (!source) return null;
	const { branch } = source;
	if (source.kind === GitSourceKind.REMOTE && !source.sshKeyId) {
		return {
			url: source.url,
			branch,
			sshKeyId: null,
			enableSubmodules: sourced.enableSubmodules,
			enableLfs: sourced.enableLfs,
			watchPaths: sourced.watchPaths,
		};
	}
	warnings.push(
		PROJECT_TRANSFER_WARNING.repositoryNotIncluded(
			serviceName,
			source.kind === GitSourceKind.REMOTE ? source.url : source.repository,
			branch
		)
	);
	return null;
}
