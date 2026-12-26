/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { RepositoryEntryType } from '@snapflow/schemas/service/enums/repository-entry-type.enum';
import { GIT_PAGE } from '../../constants/git-provider.constants';
import type { GitProvider } from '../../entities/git-provider.entity';
import {
	giteaBranchesSchema,
	giteaCommitSchema,
	giteaContentsSchema,
	giteaRepositoriesSchema,
	giteaUserSchema,
} from '../../schemas/gitea-api.schema';
import type { GitDirectory, GitFile } from '../../types/git-contents.types';
import type {
	GitBranch,
	GitHttpCredentials,
	GitPage,
	GitPageQuery,
	GitRepository,
} from '../../types/git-provider.types';
import type {
	GitAccount,
	GitOauthProviderClient,
} from '../../types/git-provider-client.types';
import { isInNamespaces } from '../../utils/git-namespace.util';
import { collectPage, matchesSearch } from '../../utils/git-page.util';
import { encodedGitPath } from '../../utils/git-path.util';
import { GitHttpService } from '../git-http.service';
import { GitTokenService } from '../git-token.service';

const API_PATH = '/api/v1';

const ENTRY_TYPES = {
	dir: RepositoryEntryType.DIRECTORY,
	file: RepositoryEntryType.FILE,
	symlink: RepositoryEntryType.SYMLINK,
	submodule: RepositoryEntryType.SUBMODULE,
} as const;

@Injectable()
export class GiteaClient implements GitOauthProviderClient {
	constructor(
		private readonly http: GitHttpService,
		private readonly tokens: GitTokenService
	) {}

	async account(
		provider: GitProvider,
		accessToken: string
	): Promise<GitAccount> {
		const { data } = await this.http.json(
			new URL(`${provider.url}${API_PATH}/user`),
			accessToken,
			giteaUserSchema
		);
		return { account: data.login, accountId: null };
	}

	async repositories(
		provider: GitProvider,
		{ search, page }: GitPageQuery
	): Promise<GitPage<GitRepository>> {
		const { accessToken } = await this.tokens.accessToken(provider.id);
		return collectPage(page, async (current) => {
			const { data, hasNext } = await this.http.json(
				pageUrl(provider, '/user/repos', current),
				accessToken,
				giteaRepositoriesSchema
			);
			return {
				items: data
					.filter(
						({ full_name }) =>
							matchesSearch(full_name, search) &&
							isInNamespaces(full_name, provider.namespaces)
					)
					.map((repository) => ({
						id: String(repository.id),
						name: repository.name,
						owner: repository.owner.login,
						fullName: repository.full_name,
						url: repository.html_url,
						defaultBranch: repository.default_branch || null,
					})),
				hasNext,
			};
		});
	}

	async branches(
		provider: GitProvider,
		repository: string,
		{ search, page }: GitPageQuery
	): Promise<GitPage<GitBranch>> {
		const { accessToken } = await this.tokens.accessToken(provider.id);
		return collectPage(page, async (current) => {
			const { data, hasNext } = await this.http.json(
				pageUrl(provider, `/repos/${repository}/branches`, current),
				accessToken,
				giteaBranchesSchema
			);
			return {
				items: data.filter(({ name }) => matchesSearch(name, search)),
				hasNext,
			};
		});
	}

	async commitMessage(
		provider: GitProvider,
		repository: string,
		commit: string
	): Promise<string> {
		const { accessToken } = await this.tokens.accessToken(provider.id);
		const { data } = await this.http.json(
			commitUrl(provider, repository, commit),
			accessToken,
			giteaCommitSchema
		);
		return data.commit.message;
	}

	async directory(
		provider: GitProvider,
		repository: string,
		commit: string,
		path: string
	): Promise<GitDirectory | null> {
		const { accessToken } = await this.tokens.accessToken(provider.id);
		const listed = await this.http.jsonIfFound(
			contentUrl(provider, `${repository}/contents`, commit, path),
			accessToken,
			giteaContentsSchema
		);
		return listed && Array.isArray(listed.data)
			? {
					entries: listed.data.map(({ name, type, size }) => ({
						name,
						type: ENTRY_TYPES[type],
						size,
					})),
					truncated: false,
				}
			: null;
	}

	async file(
		provider: GitProvider,
		repository: string,
		commit: string,
		path: string
	): Promise<GitFile | null> {
		const { accessToken } = await this.tokens.accessToken(provider.id);
		return this.http.file(
			contentUrl(provider, `${repository}/raw`, commit, path),
			accessToken
		);
	}

	cloneCredentials(provider: GitProvider): Promise<GitHttpCredentials> {
		return this.tokens.cloneCredentials(provider);
	}
}

function pageUrl(provider: GitProvider, path: string, page: number): URL {
	const url = new URL(`${provider.url}${API_PATH}${path}`);
	url.search = new URLSearchParams({
		limit: String(GIT_PAGE.GITEA_SIZE),
		page: String(page),
	}).toString();
	return url;
}

function contentUrl(
	provider: GitProvider,
	endpoint: string,
	commit: string,
	path: string
): URL {
	const location = path ? `${endpoint}/${encodedGitPath(path)}` : endpoint;
	const url = new URL(`${provider.url}${API_PATH}/repos/${location}`);
	url.search = new URLSearchParams({ ref: commit }).toString();
	return url;
}

function commitUrl(
	provider: GitProvider,
	repository: string,
	commit: string
): URL {
	const url = new URL(
		`${provider.url}${API_PATH}/repos/${repository}/git/commits/${commit}`
	);
	url.search = new URLSearchParams({
		stat: 'false',
		verification: 'false',
		files: 'false',
	}).toString();
	return url;
}
