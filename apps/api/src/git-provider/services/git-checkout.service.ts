/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable, NotFoundException } from '@nestjs/common';
import { addSeconds } from '../../common/utils/time.util';
import { GIT_REFERENCES, GIT_TOKEN } from '../constants/git-provider.constants';
import type { GitProvider } from '../entities/git-provider.entity';
import { GIT_PROVIDER_ERRORS } from '../exceptions/git-provider.exception';
import {
	type GitCheckout,
	type GitProviderSource,
	type GitSource,
	GitSourceKind,
} from '../types/git-checkout.types';
import type { GitHttpCredentials } from '../types/git-provider.types';
import { referenceCommit } from '../utils/git-references.util';
import { GitProviderService } from './git-provider.service';
import { GitReferenceService } from './git-reference.service';
import { GitRepositoryService } from './git-repository.service';
import { GithubRepositoryIdentityService } from './github-repository-identity.service';

@Injectable()
export class GitCheckoutService {
	constructor(
		private readonly providers: GitProviderService,
		private readonly repositories: GitRepositoryService,
		private readonly references: GitReferenceService,
		private readonly githubRepositories: GithubRepositoryIdentityService
	) {}

	async checkout(
		organizationId: string,
		source: GitSource
	): Promise<GitCheckout> {
		const { branch, revision } = source;
		if (source.kind === GitSourceKind.PROVIDER) {
			return this.providerCheckout(organizationId, source);
		}
		const { references, sshKeyId } = await this.references.listRemote(
			organizationId,
			source.url,
			source.sshKeyId
		);
		return remoteCheckout(
			source.url,
			branch,
			revision ?? branchCommit(references, branch),
			sshKeyId
		);
	}

	async publicReferenceCheckout(
		organizationId: string,
		url: string,
		reference: string
	): Promise<GitCheckout | null> {
		const { references } = await this.references.listRemote(
			organizationId,
			url,
			null
		);
		const commit = referenceCommit(references, reference);
		return commit ? remoteCheckout(url, reference, commit, null) : null;
	}

	async commitMessage(
		organizationId: string,
		source: GitSource,
		commit: string
	): Promise<string | null> {
		if (source.kind !== GitSourceKind.PROVIDER) return null;
		return this.repositories.commitMessage(
			await this.providers.findInOrganization(
				organizationId,
				source.providerId
			),
			source.repository,
			commit
		);
	}

	private async providerCheckout(
		organizationId: string,
		source: GitProviderSource
	): Promise<GitCheckout> {
		const { providerId, repository, branch, revision } = source;
		const provider = await this.providers.findInOrganization(
			organizationId,
			providerId
		);
		const issue = () => this.credentials(provider, source);
		let authentication = await issue();
		const url = `${provider.url}/${repository}.git`;
		const references = await this.references.listHttp(url, authentication);
		return {
			url,
			branch,
			commit: revision ?? branchCommit(references, branch),
			sshKeyId: null,
			archiveHash: null,
			authentication,
			authenticate: async () => {
				if (!isFresh(authentication)) authentication = await issue();
				return authentication;
			},
		};
	}

	private async credentials(
		provider: GitProvider,
		{ repository, repositoryId, submodules }: GitProviderSource
	): Promise<GitHttpCredentials> {
		try {
			return await this.repositories.cloneCredentials(
				provider,
				{ repository, repositoryId },
				submodules
			);
		} catch (error) {
			if (!repositoryId || !(error instanceof NotFoundException)) throw error;
			const replacementId = await this.githubRepositories.replacement(
				provider,
				repositoryId,
				repository
			);
			if (!replacementId) throw error;
			return this.repositories.cloneCredentials(
				provider,
				{ repository, repositoryId: replacementId },
				submodules
			);
		}
	}
}

function remoteCheckout(
	url: string,
	branch: string,
	commit: string,
	sshKeyId: string | null
): GitCheckout {
	return {
		url,
		branch,
		commit,
		sshKeyId,
		archiveHash: null,
		authentication: null,
		authenticate: () => Promise.resolve(null),
	};
}

function isFresh({ expiresAt }: GitHttpCredentials): boolean {
	return expiresAt > addSeconds(new Date(), GIT_TOKEN.REFRESH_MARGIN_SECONDS);
}

function branchCommit(
	references: ReadonlyMap<string, string>,
	branch: string
): string {
	const commit = references.get(`${GIT_REFERENCES.BRANCH_PREFIX}${branch}`);
	if (!commit) throw GIT_PROVIDER_ERRORS.branchNotFound(branch);
	return commit;
}
