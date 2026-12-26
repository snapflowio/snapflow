/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { GitProviderType } from '@snapflow/schemas/git-provider/enums/git-provider-type.enum';
import { GIT_PAGE } from '../constants/git-provider.constants';
import type { GitProvider } from '../entities/git-provider.entity';
import type { GitCloneScope } from '../types/git-checkout.types';
import type { GitDirectory, GitFile } from '../types/git-contents.types';
import type {
	GitBranch,
	GitHttpCredentials,
	GitOauthProviderType,
	GitPage,
	GitPageQuery,
	GitRepository,
} from '../types/git-provider.types';
import type {
	GitAccount,
	GitOauthProviderClient,
	GitProviderClient,
} from '../types/git-provider-client.types';
import { assertInNamespaces } from '../utils/git-namespace.util';
import { matchesSearch, slicePage } from '../utils/git-page.util';
import { branchNames } from '../utils/git-references.util';
import { BitbucketClient } from './clients/bitbucket.client';
import { GiteaClient } from './clients/gitea.client';
import { GithubClient } from './clients/github.client';
import { GitlabClient } from './clients/gitlab.client';
import { GitReferenceService } from './git-reference.service';

@Injectable()
export class GitRepositoryService {
	private readonly oauthClients: Readonly<
		Record<GitOauthProviderType, GitOauthProviderClient>
	>;
	private readonly clients: Readonly<
		Record<GitProviderType, GitProviderClient>
	>;

	constructor(
		private readonly github: GithubClient,
		gitlab: GitlabClient,
		gitea: GiteaClient,
		private readonly bitbucket: BitbucketClient,
		private readonly references: GitReferenceService
	) {
		this.oauthClients = {
			[GitProviderType.GITLAB]: gitlab,
			[GitProviderType.GITEA]: gitea,
			[GitProviderType.BITBUCKET]: bitbucket,
		};
		this.clients = { ...this.oauthClients, [GitProviderType.GITHUB]: github };
	}

	account(
		type: GitOauthProviderType,
		provider: GitProvider,
		accessToken: string
	): Promise<GitAccount> {
		return this.oauthClients[type].account(provider, accessToken);
	}

	repositories(
		provider: GitProvider,
		query: GitPageQuery
	): Promise<GitPage<GitRepository>> {
		return this.clients[provider.type].repositories(provider, query);
	}

	branches(
		provider: GitProvider,
		repository: string,
		query: GitPageQuery
	): Promise<GitPage<GitBranch>> {
		assertAllowed(provider, repository);
		return this.clients[provider.type].branches(provider, repository, query);
	}

	async remoteBranches(
		organizationId: string,
		address: string,
		sshKeyId: string | null,
		{ search, page }: GitPageQuery
	): Promise<GitPage<GitBranch>> {
		const { references } = await this.references.listRemote(
			organizationId,
			address,
			sshKeyId
		);
		const branches = branchNames(references)
			.filter((name) => matchesSearch(name, search))
			.map((name) => ({ name }));
		return slicePage(branches, page);
	}

	commitMessage(
		provider: GitProvider,
		repository: string,
		commit: string
	): Promise<string> {
		assertAllowed(provider, repository);
		return this.clients[provider.type].commitMessage(
			provider,
			repository,
			commit
		);
	}

	directory(
		provider: GitProvider,
		repository: string,
		commit: string,
		path: string
	): Promise<GitDirectory | null> {
		assertAllowed(provider, repository);
		return this.clients[provider.type].directory(
			provider,
			repository,
			commit,
			path
		);
	}

	file(
		provider: GitProvider,
		repository: string,
		commit: string,
		path: string
	): Promise<GitFile | null> {
		assertAllowed(provider, repository);
		return this.clients[provider.type].file(provider, repository, commit, path);
	}

	async changedFiles(
		provider: GitProvider,
		repository: string,
		from: string,
		to: string
	): Promise<string[] | null> {
		if (provider.type !== GitProviderType.BITBUCKET) return null;
		assertAllowed(provider, repository);
		return this.bitbucket.changedFiles(provider, repository, from, to);
	}

	cloneCredentials(
		provider: GitProvider,
		scope: GitCloneScope,
		submodules: boolean
	): Promise<GitHttpCredentials> {
		assertAllowed(provider, scope.repository);
		return this.clients[provider.type].cloneCredentials(
			provider,
			submodules ? null : scope
		);
	}

	githubRepositoryId(
		provider: GitProvider,
		repository: string
	): Promise<string | null> {
		return this.github.repositoryId(provider, repository);
	}

	async test(
		provider: GitProvider
	): Promise<{ repositoryCount: number; hasMore: boolean }> {
		const { items, nextPage } = await this.repositories(provider, {
			page: GIT_PAGE.FIRST,
		});
		return { repositoryCount: items.length, hasMore: nextPage !== null };
	}
}

function assertAllowed(provider: GitProvider, repository: string): void {
	assertInNamespaces(repository, provider.namespaces);
}
