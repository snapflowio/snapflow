/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { GitProviderType } from '@snapflow/schemas/git-provider/enums/git-provider-type.enum';
import type { GitSourcedService } from '../entities/git-sourced-service.entity';

export const PROVIDER_COLUMNS = {
	[GitProviderType.GITHUB]: {
		providerId: 'githubProviderId',
		owner: 'owner',
		repository: 'repository',
		branch: 'branch',
	},
	[GitProviderType.GITLAB]: {
		providerId: 'gitlabProviderId',
		owner: 'gitlabOwner',
		repository: 'gitlabRepository',
		branch: 'gitlabBranch',
	},
	[GitProviderType.GITEA]: {
		providerId: 'giteaProviderId',
		owner: 'giteaOwner',
		repository: 'giteaRepository',
		branch: 'giteaBranch',
	},
	[GitProviderType.BITBUCKET]: {
		providerId: 'bitbucketProviderId',
		owner: 'bitbucketOwner',
		repository: 'bitbucketRepository',
		branch: 'bitbucketBranch',
	},
} as const satisfies Record<
	GitProviderType,
	Record<
		'providerId' | 'owner' | 'repository' | 'branch',
		keyof GitSourcedService
	>
>;

export const REMOTE_SOURCE_TYPE = 'git';

export const COMMIT_TITLE_MAXIMUM_LENGTH = 255;

export const GIT_SOURCE_LOG = {
	fetching: (url: string, commit: string) => `Fetching ${url} at ${commit}`,
	commitMessageUnavailable: (reason: string) =>
		`Could not read the commit message: ${reason}`,
} as const;

export const commitDescription = (commit: string): string =>
	`Commit: ${commit}`;
