/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { GitProvider } from '../entities/git-provider.entity';
import type { GitCloneScope } from './git-checkout.types';
import type { GitDirectory, GitFile } from './git-contents.types';
import type {
	GitBranch,
	GitHttpCredentials,
	GitPage,
	GitPageQuery,
	GitRepository,
} from './git-provider.types';

export interface GitProviderClient {
	repositories(
		provider: GitProvider,
		query: GitPageQuery
	): Promise<GitPage<GitRepository>>;
	branches(
		provider: GitProvider,
		repository: string,
		query: GitPageQuery
	): Promise<GitPage<GitBranch>>;
	commitMessage(
		provider: GitProvider,
		repository: string,
		commit: string
	): Promise<string>;
	directory(
		provider: GitProvider,
		repository: string,
		commit: string,
		path: string
	): Promise<GitDirectory | null>;
	file(
		provider: GitProvider,
		repository: string,
		commit: string,
		path: string
	): Promise<GitFile | null>;
	cloneCredentials(
		provider: GitProvider,
		scope: GitCloneScope | null
	): Promise<GitHttpCredentials>;
}

export type GitAccount = Pick<GitProvider, 'account' | 'accountId'>;

export interface GitOauthProviderClient extends GitProviderClient {
	account(provider: GitProvider, accessToken: string): Promise<GitAccount>;
}
