/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	deleteGitProvider,
	type GitProvider,
	type ListRemoteBranches,
	listRemoteGitBranches,
} from '@snapflow/api-client';
import {
	connectGitProviderMutation,
	createGithubAppMutation,
	createGitProviderMutation,
	getGitOauthApplicationOptions,
	listGitBranchesInfiniteOptions,
	listGitProvidersOptions,
	listGitProvidersQueryKey,
	listGitRepositoriesInfiniteOptions,
	testGitProviderMutation,
	updateGitProviderMutation,
} from '@snapflow/api-client/svelte-query';
import { infiniteQueryOptions, mutationOptions } from '@tanstack/svelte-query';
import { appMutationOptions } from '#lib/api/client/mutation-meta.ts';
import { countLabel } from '#lib/utils/format.ts';

const REMOTE_BRANCHES_KEY = 'remoteGitBranches';

const GIT_PAGES = {
	initialPageParam: 1,
	getNextPageParam: ({ nextPage }: { nextPage: number | null }) =>
		nextPage ?? undefined,
};

export type GitRemoteAccess = Pick<ListRemoteBranches, 'url' | 'sshKeyId'>;

export function gitProvidersQueryOptions() {
	return listGitProvidersOptions();
}

export function gitOauthApplicationQueryOptions() {
	return getGitOauthApplicationOptions();
}

export function gitRepositoriesInfiniteOptions(
	gitProviderId: string,
	search: string
) {
	return {
		...listGitRepositoriesInfiniteOptions({
			path: { gitProviderId },
			query: { search: search || undefined },
		}),
		...GIT_PAGES,
	};
}

export function gitBranchesInfiniteOptions(
	gitProviderId: string,
	repository: string,
	search: string
) {
	return {
		...listGitBranchesInfiniteOptions({
			path: { gitProviderId },
			query: { repository, search: search || undefined },
		}),
		...GIT_PAGES,
	};
}

export function remoteGitBranchesInfiniteOptions(
	remote: GitRemoteAccess,
	search: string
) {
	return infiniteQueryOptions({
		queryKey: [REMOTE_BRANCHES_KEY, remote, search],
		queryFn: async ({ pageParam, signal }) =>
			(
				await listRemoteGitBranches({
					body: { ...remote, search: search || undefined, page: pageParam },
					signal,
				})
			).data,
		...GIT_PAGES,
	});
}

export function createGithubAppMutationOptions() {
	return mutationOptions({
		...createGithubAppMutation(),
		meta: { failure: 'Failed to start the GitHub App' },
	});
}

export function createGitProviderMutationOptions() {
	return mutationOptions({
		...createGitProviderMutation(),
		meta: {
			invalidates: [listGitProvidersQueryKey()],
			failure: 'Failed to add the git provider',
		},
	});
}

export function connectGitProviderMutationOptions() {
	return mutationOptions({
		...connectGitProviderMutation(),
		meta: {
			invalidates: [listGitProvidersQueryKey()],
			failure: 'Failed to connect the git provider',
		},
	});
}

export function updateGitProviderMutationOptions() {
	return mutationOptions({
		...updateGitProviderMutation(),
		meta: {
			invalidates: [listGitProvidersQueryKey()],
			success: 'Git provider updated',
			failure: 'Failed to update the git provider',
		},
	});
}

export function testGitProviderMutationOptions() {
	return appMutationOptions({
		...testGitProviderMutation(),
		meta: {
			success: ({ repositoryCount, hasMore }) =>
				`Snapflow can read ${countLabel(repositoryCount, 'repository', 'repositories', hasMore)}`,
			failure: 'The connection test failed',
		},
	});
}

export function deleteGitProviderMutationOptions() {
	return mutationOptions({
		mutationFn: async (provider: GitProvider) => {
			await deleteGitProvider({ path: { gitProviderId: provider.id } });
			return provider;
		},
		meta: {
			invalidates: [listGitProvidersQueryKey()],
			failure: 'Failed to delete the git provider',
		},
	});
}
