/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { GitProvider } from '../entities/git-provider.entity';

export interface GitPullRequestAuthor {
	name: string;
	id: string | null;
}

export interface GitPullRequest {
	id: string;
	number: number;
	title: string;
	url: string;
	author: GitPullRequestAuthor;
	baseBranch: string;
	branch: string;
	commit: string;
	fromFork: boolean;
	labels: readonly string[];
	open: boolean;
}

export interface GitWritePermission {
	level: string | null;
	canWrite: boolean;
}

export interface GitPullRequestReference {
	repository: string;
	number: number;
}

export interface GitPullRequestClient {
	pullRequest(
		provider: GitProvider,
		reference: GitPullRequestReference
	): Promise<GitPullRequest | null>;
	permission(
		provider: GitProvider,
		repository: string,
		author: GitPullRequestAuthor
	): Promise<GitWritePermission>;
	changedFiles(
		provider: GitProvider,
		reference: GitPullRequestReference
	): Promise<readonly string[] | null>;
	findComment(
		provider: GitProvider,
		reference: GitPullRequestReference,
		marker: string
	): Promise<string | null>;
	createComment(
		provider: GitProvider,
		reference: GitPullRequestReference,
		body: string
	): Promise<string>;
	updateComment(
		provider: GitProvider,
		reference: GitPullRequestReference,
		commentId: string,
		body: string
	): Promise<boolean>;
}
