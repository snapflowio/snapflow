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
import { GITHUB_WRITE_PERMISSIONS } from '../constants/github.constants';
import type { GitProvider } from '../entities/git-provider.entity';
import type { GitOauthProviderType } from '../types/git-provider.types';
import type {
	GitPullRequest,
	GitPullRequestAuthor,
	GitPullRequestClient,
	GitPullRequestReference,
	GitWritePermission,
} from '../types/git-pull-request.types';
import { assertInNamespaces } from '../utils/git-namespace.util';
import { BitbucketPullRequestClient } from './clients/bitbucket-pull-request.client';
import { GiteaPullRequestClient } from './clients/gitea-pull-request.client';
import { GitlabPullRequestClient } from './clients/gitlab-pull-request.client';
import { GithubPullRequestService } from './github-pull-request.service';

@Injectable()
export class GitPullRequestService {
	private readonly clients: Readonly<
		Record<GitOauthProviderType, GitPullRequestClient>
	>;

	constructor(
		private readonly github: GithubPullRequestService,
		gitlab: GitlabPullRequestClient,
		gitea: GiteaPullRequestClient,
		bitbucket: BitbucketPullRequestClient
	) {
		this.clients = {
			[GitProviderType.GITLAB]: gitlab,
			[GitProviderType.GITEA]: gitea,
			[GitProviderType.BITBUCKET]: bitbucket,
		};
	}

	pullRequest(
		type: GitOauthProviderType,
		provider: GitProvider,
		reference: GitPullRequestReference
	): Promise<GitPullRequest | null> {
		assertInNamespaces(reference.repository, provider.namespaces);
		return this.clients[type].pullRequest(provider, reference);
	}

	async permission(
		provider: GitProvider,
		repository: string,
		author: GitPullRequestAuthor
	): Promise<GitWritePermission> {
		if (provider.type === GitProviderType.GITHUB) {
			const level = await this.github.permission(
				provider,
				repository,
				author.name
			);
			return { level, canWrite: GITHUB_WRITE_PERMISSIONS.has(level) };
		}
		assertInNamespaces(repository, provider.namespaces);
		return this.clients[provider.type].permission(provider, repository, author);
	}

	changedFiles(
		provider: GitProvider,
		reference: GitPullRequestReference
	): Promise<readonly string[] | null> {
		if (provider.type === GitProviderType.GITHUB) {
			return this.github.changedFiles(
				provider,
				reference.repository,
				reference.number
			);
		}
		assertInNamespaces(reference.repository, provider.namespaces);
		return this.clients[provider.type].changedFiles(provider, reference);
	}

	findComment(
		provider: GitProvider,
		reference: GitPullRequestReference,
		marker: string
	): Promise<string | null> {
		if (provider.type === GitProviderType.GITHUB) {
			return this.github.findComment(
				provider,
				reference.repository,
				reference.number,
				marker
			);
		}
		assertInNamespaces(reference.repository, provider.namespaces);
		return this.clients[provider.type].findComment(provider, reference, marker);
	}

	createComment(
		provider: GitProvider,
		reference: GitPullRequestReference,
		body: string
	): Promise<string> {
		if (provider.type === GitProviderType.GITHUB) {
			return this.github.createComment(
				provider,
				reference.repository,
				reference.number,
				body
			);
		}
		assertInNamespaces(reference.repository, provider.namespaces);
		return this.clients[provider.type].createComment(provider, reference, body);
	}

	updateComment(
		provider: GitProvider,
		reference: GitPullRequestReference,
		commentId: string,
		body: string
	): Promise<boolean> {
		if (provider.type === GitProviderType.GITHUB) {
			return this.github.updateComment(
				provider,
				reference.repository,
				commentId,
				body
			);
		}
		assertInNamespaces(reference.repository, provider.namespaces);
		return this.clients[provider.type].updateComment(
			provider,
			reference,
			commentId,
			body
		);
	}
}
