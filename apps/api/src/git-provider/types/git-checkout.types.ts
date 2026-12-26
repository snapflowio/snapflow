/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { GitHttpCredentials } from './git-provider.types';

export enum GitSourceKind {
	PROVIDER = 'provider',
	REMOTE = 'remote',
}

export interface GitProviderSource {
	kind: GitSourceKind.PROVIDER;
	providerId: string;
	repository: string;
	repositoryId: string | null;
	branch: string;
	revision: string | null;
	submodules: boolean;
}

export type GitCloneScope = Pick<
	GitProviderSource,
	'repository' | 'repositoryId'
>;

export interface GitRemoteSource {
	kind: GitSourceKind.REMOTE;
	url: string;
	sshKeyId: string | null;
	branch: string;
	revision: string | null;
}

export type GitSource = GitProviderSource | GitRemoteSource;

export interface GitCheckout {
	url: string;
	branch: string;
	commit: string;
	sshKeyId: string | null;
	archiveHash: string | null;
	authentication: GitHttpCredentials | null;
	authenticate(): Promise<GitHttpCredentials | null>;
}
