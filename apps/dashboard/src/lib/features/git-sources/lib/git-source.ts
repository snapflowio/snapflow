/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type Application,
	ApplicationSourceType,
	type Compose,
	GitProviderType,
} from '@snapflow/api-client';
import Git from '#lib/components/icons/git.svelte';
import type { IconComponent } from '#lib/components/icons/icon-component.ts';
import {
	GIT_PROVIDER_ICON,
	GIT_PROVIDER_LABEL,
} from '#lib/features/git-providers/lib/git-provider-types.ts';

const GIT = ApplicationSourceType.Git;

export type GitSourceType = GitProviderType | typeof GIT;

export type GitSourceService = Pick<
	Application | Compose,
	| 'name'
	| 'sourceType'
	| 'lastSourceRevision'
	| 'watchPaths'
	| 'enableSubmodules'
	| 'enableLfs'
	| GitSourceType
>;

export const SOURCE_PARAM = 'source';

const SHORT_COMMIT_LENGTH = 7;

const COMMIT_PATH: Readonly<Record<GitProviderType, string>> = {
	[GitProviderType.Github]: 'commit',
	[GitProviderType.Gitlab]: '-/commit',
	[GitProviderType.Gitea]: 'commit',
	[GitProviderType.Bitbucket]: 'commits',
};

export const GIT_SOURCE_LABEL: Readonly<Record<GitSourceType, string>> = {
	...GIT_PROVIDER_LABEL,
	[GIT]: 'Git address',
};

export const GIT_SOURCE_ICON: Readonly<Record<GitSourceType, IconComponent>> = {
	...GIT_PROVIDER_ICON,
	[GIT]: Git,
};

export const GIT_SOURCE_ORDER = [
	...Object.values(GitProviderType),
	GIT,
] as const;

export function isGitProviderSource(source: string): source is GitProviderType {
	return Object.hasOwn(GIT_PROVIDER_LABEL, source);
}

export function isGitSource(source: string): source is GitSourceType {
	return Object.hasOwn(GIT_SOURCE_LABEL, source);
}

export function hasRepository(service: GitSourceService): boolean {
	const { sourceType } = service;
	return isGitSource(sourceType) && service[sourceType] !== null;
}

export function commitHref(
	type: GitProviderType,
	repositoryUrl: string,
	commit: string
): string {
	return `${repositoryUrl}/${COMMIT_PATH[type]}/${commit}`;
}

export function shortCommit(commit: string): string {
	return commit.slice(0, SHORT_COMMIT_LENGTH);
}
