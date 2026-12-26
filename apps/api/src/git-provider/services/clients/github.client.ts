/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import type { Octokit } from '@octokit/rest';
import { RepositoryEntryType } from '@snapflow/schemas/service/enums/repository-entry-type.enum';
import { GIT_CONTENTS, GIT_PAGE } from '../../constants/git-provider.constants';
import {
	GITHUB_APP,
	GITHUB_TOKEN_USERNAME,
} from '../../constants/github.constants';
import type { GitProvider } from '../../entities/git-provider.entity';
import type { GitCloneScope } from '../../types/git-checkout.types';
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
import type { GitProviderClient } from '../../types/git-provider-client.types';
import { repositoryNameParts } from '../../utils/git-namespace.util';
import {
	collectPage,
	hasNextLink,
	matchesSearch,
} from '../../utils/git-page.util';
import { nullWhenMissing } from '../../utils/git-request-error.util';
import { GitHttpService } from '../git-http.service';
import {
	GithubAppService,
	type InstallationScope,
} from '../github-app.service';

type InstallationRepository = Awaited<
	ReturnType<Octokit['rest']['apps']['listReposAccessibleToInstallation']>
>['data']['repositories'][number];

type RepositoryContents = Awaited<
	ReturnType<Octokit['rest']['repos']['getContent']>
>['data'];
type RepositoryContent = Extract<
	RepositoryContents,
	readonly unknown[]
>[number];

const CONTENT_ENCODING = 'base64';

const ENTRY_TYPES: Readonly<
	Record<RepositoryContent['type'], RepositoryEntryType>
> = {
	dir: RepositoryEntryType.DIRECTORY,
	file: RepositoryEntryType.FILE,
	symlink: RepositoryEntryType.SYMLINK,
	submodule: RepositoryEntryType.SUBMODULE,
};

@Injectable()
export class GithubClient implements GitProviderClient {
	constructor(
		private readonly apps: GithubAppService,
		private readonly http: GitHttpService
	) {}

	async repositories(
		provider: GitProvider,
		{ search, page }: GitPageQuery
	): Promise<GitPage<GitRepository>> {
		const { rest } = await this.apps.installationClient(provider);
		return this.http.use(provider.url, () =>
			collectPage(page, async (current) => {
				const { data, headers } =
					await rest.apps.listReposAccessibleToInstallation({
						per_page: GIT_PAGE.SIZE,
						page: current,
					});
				return {
					items: data.repositories
						.filter(({ full_name }) => matchesSearch(full_name, search))
						.map(toRepository),
					hasNext: hasNextLink(headers.link),
				};
			})
		);
	}

	async branches(
		provider: GitProvider,
		repository: string,
		{ search, page }: GitPageQuery
	): Promise<GitPage<GitBranch>> {
		const { owner, name: repo } = repositoryNameParts(repository);
		const { rest } = await this.apps.installationClient(provider);
		return this.http.use(provider.url, () =>
			collectPage(page, async (current) => {
				const { data, headers } = await rest.repos.listBranches({
					owner,
					repo,
					per_page: GIT_PAGE.SIZE,
					page: current,
				});
				return {
					items: data
						.filter(({ name }) => matchesSearch(name, search))
						.map(({ name }) => ({ name })),
					hasNext: hasNextLink(headers.link),
				};
			})
		);
	}

	async commitMessage(
		provider: GitProvider,
		repository: string,
		commit: string
	): Promise<string> {
		const { owner, name: repo } = repositoryNameParts(repository);
		const { rest } = await this.apps.installationClient(provider);
		return this.http.use(provider.url, async () => {
			const { data } = await rest.git.getCommit({
				owner,
				repo,
				commit_sha: commit,
			});
			return data.message;
		});
	}

	async directory(
		provider: GitProvider,
		repository: string,
		commit: string,
		path: string
	): Promise<GitDirectory | null> {
		const contents = await this.contents(provider, repository, commit, path);
		return Array.isArray(contents)
			? {
					entries: contents.map(toEntry),
					truncated: contents.length >= GIT_CONTENTS.GITHUB_MAXIMUM_ENTRIES,
				}
			: null;
	}

	async file(
		provider: GitProvider,
		repository: string,
		commit: string,
		path: string
	): Promise<GitFile | null> {
		const contents = await this.contents(provider, repository, commit, path);
		if (!contents || Array.isArray(contents) || contents.type !== 'file') {
			return null;
		}
		return {
			content:
				contents.encoding === CONTENT_ENCODING
					? Buffer.from(contents.content, CONTENT_ENCODING)
					: null,
		};
	}

	private async contents(
		provider: GitProvider,
		repository: string,
		commit: string,
		path: string
	): Promise<RepositoryContents | null> {
		const { owner, name: repo } = repositoryNameParts(repository);
		const { rest } = await this.apps.installationClient(provider);
		return this.http.use(provider.url, () =>
			nullWhenMissing(async () => {
				const { data } = await rest.repos.getContent({
					owner,
					repo,
					path,
					ref: commit,
				});
				return data;
			})
		);
	}

	async repositoryId(
		provider: GitProvider,
		repository: string
	): Promise<string | null> {
		const { owner, name: repo } = repositoryNameParts(repository);
		const { rest } = await this.apps.installationClient(provider);
		return this.http.use(provider.url, () =>
			nullWhenMissing(async () => {
				const { data } = await rest.repos.get({ owner, repo });
				return String(data.id);
			})
		);
	}

	async cloneCredentials(
		provider: GitProvider,
		scope: GitCloneScope | null
	): Promise<GitHttpCredentials> {
		const { token, expiresAt } = await this.apps.installationToken(provider, {
			permissions: { contents: GITHUB_APP.PERMISSIONS.contents },
			...(scope && repositoryScope(scope)),
		});
		return { username: GITHUB_TOKEN_USERNAME, password: token, expiresAt };
	}
}

function repositoryScope({
	repository,
	repositoryId,
}: GitCloneScope): InstallationScope {
	return repositoryId
		? { repositoryIds: [Number(repositoryId)] }
		: { repositoryNames: [repositoryNameParts(repository).name] };
}

function toEntry({
	name,
	type,
	size,
	download_url: downloadUrl,
}: RepositoryContent): GitDirectoryEntry {
	const listed = ENTRY_TYPES[type];
	return {
		name,
		type:
			listed === RepositoryEntryType.FILE && !downloadUrl
				? RepositoryEntryType.SUBMODULE
				: listed,
		size,
	};
}

function toRepository(repository: InstallationRepository): GitRepository {
	return {
		id: String(repository.id),
		name: repository.name,
		owner: repository.owner.login,
		fullName: repository.full_name,
		url: repository.html_url,
		defaultBranch: repository.default_branch,
	};
}
