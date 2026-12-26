/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { GitProviderType } from '@snapflow/schemas/git-provider/enums/git-provider-type.enum';
import {
	type GitSource,
	GitSourceKind,
} from '../../git-provider/types/git-checkout.types';
import {
	PROVIDER_COLUMNS,
	REMOTE_SOURCE_TYPE,
} from '../constants/git-source.constants';
import type { GitSourcedService } from '../entities/git-sourced-service.entity';

export interface ProviderSource {
	gitProviderId: string;
	repository: string;
	branch: string;
}

export interface RemoteSource {
	url: string;
	branch: string;
	sshKeyId: string | null;
}

export function providerSource(
	sourced: GitSourcedService,
	type: GitProviderType
): ProviderSource | null {
	const columns = PROVIDER_COLUMNS[type];
	const gitProviderId = sourced[columns.providerId];
	const owner = sourced[columns.owner];
	const repository = sourced[columns.repository];
	const branch = sourced[columns.branch];
	return gitProviderId && owner && repository && branch
		? { gitProviderId, repository: `${owner}/${repository}`, branch }
		: null;
}

export function remoteSource({
	customGitUrl,
	customGitBranch,
	customGitSshKeyId,
}: GitSourcedService): RemoteSource | null {
	return customGitUrl && customGitBranch
		? {
				url: customGitUrl,
				branch: customGitBranch,
				sshKeyId: customGitSshKeyId,
			}
		: null;
}

export function activeProviderType({
	sourceType,
}: Pick<GitSourcedService, 'sourceType'>): GitProviderType | null {
	return (
		Object.values(GitProviderType).find(
			(candidate) => candidate === sourceType
		) ?? null
	);
}

export function activeGitSource(
	sourced: GitSourcedService,
	revision: string | null = null
): GitSource | null {
	const type = activeProviderType(sourced);
	if (type) {
		const provider = providerSource(sourced, type);
		return (
			provider && {
				kind: GitSourceKind.PROVIDER,
				providerId: provider.gitProviderId,
				repository: provider.repository,
				repositoryId:
					type === GitProviderType.GITHUB ? sourced.githubRepositoryId : null,
				branch: provider.branch,
				revision,
				submodules: sourced.enableSubmodules,
			}
		);
	}
	if (sourced.sourceType !== REMOTE_SOURCE_TYPE) return null;
	const remote = remoteSource(sourced);
	return remote && { kind: GitSourceKind.REMOTE, ...remote, revision };
}

export function tracksSameBranch(
	left: GitSource | null,
	right: GitSource | null
): boolean {
	if (!left || !right || left.branch !== right.branch) return false;
	if (left.kind === GitSourceKind.PROVIDER) {
		return (
			right.kind === GitSourceKind.PROVIDER &&
			left.providerId === right.providerId &&
			left.repository === right.repository
		);
	}
	return right.kind === GitSourceKind.REMOTE && left.url === right.url;
}
