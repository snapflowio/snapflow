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
	gitlabBranchesSchema,
	gitlabCommitSchema,
	gitlabProjectsSchema,
	gitlabTreeSchema,
	gitlabUserSchema,
} from '../../schemas/gitlab-api.schema';
import type {
	GitDirectory,
	GitDirectoryEntry,
	GitFile,
} from '../../types/git-contents.types';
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
import { collectPage } from '../../utils/git-page.util';
import { GitHttpService } from '../git-http.service';
import { GitTokenService } from '../git-token.service';

const API_PATH = '/api/v4';
const SYMLINK_MODE = '120000';

const ENTRY_TYPES = {
	tree: RepositoryEntryType.DIRECTORY,
	blob: RepositoryEntryType.FILE,
	commit: RepositoryEntryType.SUBMODULE,
} as const;

@Injectable()
export class GitlabClient implements GitOauthProviderClient {
	constructor(
		private readonly http: GitHttpService,
		private readonly tokens: GitTokenService
	) {}

	async account(
		provider: GitProvider,
		accessToken: string
	): Promise<GitAccount> {
		const { data } = await this.http.json(
			apiUrl(provider, '/user'),
			accessToken,
			gitlabUserSchema
		);
		return { account: data.username, accountId: null };
	}

	async repositories(
		provider: GitProvider,
		{ search, page }: GitPageQuery
	): Promise<GitPage<GitRepository>> {
		const { accessToken } = await this.tokens.accessToken(provider.id);
		return collectPage(page, async (current) => {
			const { data, hasNext } = await this.http.json(
				apiUrl(provider, '/projects', {
					membership: 'true',
					simple: 'true',
					order_by: 'last_activity_at',
					per_page: String(GIT_PAGE.SIZE),
					page: String(current),
					...(search && { search, search_namespaces: 'true' }),
				}),
				accessToken,
				gitlabProjectsSchema
			);
			return {
				items: data
					.filter((project) =>
						isInNamespaces(project.path_with_namespace, provider.namespaces)
					)
					.map((project) => ({
						id: String(project.id),
						name: project.path,
						owner: project.namespace.full_path,
						fullName: project.path_with_namespace,
						url: project.web_url,
						defaultBranch: project.default_branch ?? null,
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
		const { data, hasNext } = await this.http.json(
			apiUrl(
				provider,
				`/projects/${encodeURIComponent(repository)}/repository/branches`,
				{
					per_page: String(GIT_PAGE.SIZE),
					page: String(page),
					...(search && { search }),
				}
			),
			accessToken,
			gitlabBranchesSchema
		);
		return { items: data, nextPage: hasNext ? page + 1 : null };
	}

	async commitMessage(
		provider: GitProvider,
		repository: string,
		commit: string
	): Promise<string> {
		const { accessToken } = await this.tokens.accessToken(provider.id);
		const { data } = await this.http.json(
			apiUrl(
				provider,
				`/projects/${encodeURIComponent(repository)}/repository/commits/${commit}`
			),
			accessToken,
			gitlabCommitSchema
		);
		return data.message;
	}

	async directory(
		provider: GitProvider,
		repository: string,
		commit: string,
		path: string
	): Promise<GitDirectory | null> {
		const { accessToken } = await this.tokens.accessToken(provider.id);
		const entries: GitDirectoryEntry[] = [];
		for (let page = 1; page <= GIT_PAGE.MAXIMUM_REQUESTS; page += 1) {
			const listed = await this.http.jsonIfFound(
				apiUrl(
					provider,
					`/projects/${encodeURIComponent(repository)}/repository/tree`,
					{
						ref: commit,
						per_page: String(GIT_PAGE.SIZE),
						page: String(page),
						...(path && { path }),
					}
				),
				accessToken,
				gitlabTreeSchema
			);
			if (!listed) return null;
			entries.push(
				...listed.data.map(({ name, type, mode }) => ({
					name,
					type:
						mode === SYMLINK_MODE
							? RepositoryEntryType.SYMLINK
							: ENTRY_TYPES[type],
					size: null,
				}))
			);
			if (!listed.hasNext) return { entries, truncated: false };
		}
		return { entries, truncated: true };
	}

	async file(
		provider: GitProvider,
		repository: string,
		commit: string,
		path: string
	): Promise<GitFile | null> {
		const { accessToken } = await this.tokens.accessToken(provider.id);
		return this.http.file(
			apiUrl(
				provider,
				`/projects/${encodeURIComponent(repository)}/repository/files/${encodeURIComponent(path)}/raw`,
				{ ref: commit }
			),
			accessToken
		);
	}

	cloneCredentials(provider: GitProvider): Promise<GitHttpCredentials> {
		return this.tokens.cloneCredentials(provider);
	}
}

function apiUrl(
	provider: GitProvider,
	path: string,
	query: Record<string, string> = {}
): URL {
	const url = new URL(`${provider.url}${API_PATH}${path}`);
	url.search = new URLSearchParams(query).toString();
	return url;
}
