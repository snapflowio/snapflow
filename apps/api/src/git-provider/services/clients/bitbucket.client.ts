/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { posix } from 'node:path';
import { Injectable } from '@nestjs/common';
import { RepositoryEntryType } from '@snapflow/schemas/service/enums/repository-entry-type.enum';
import { GIT_PAGE } from '../../constants/git-provider.constants';
import type { GitProvider } from '../../entities/git-provider.entity';
import {
	type BitbucketSourceEntry,
	bitbucketBranchesSchema,
	bitbucketCommitSchema,
	bitbucketDiffstatSchema,
	bitbucketRepositoriesSchema,
	bitbucketSourceSchema,
	bitbucketUserSchema,
} from '../../schemas/bitbucket-api.schema';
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
import { repositoryNameParts } from '../../utils/git-namespace.util';
import { encodedGitPath } from '../../utils/git-path.util';
import { GitHttpService } from '../git-http.service';
import { GitTokenService } from '../git-token.service';

const API_URL = 'https://api.bitbucket.org/2.0/repositories';
const USER_URL = 'https://api.bitbucket.org/2.0/user';

const ENTRY_TYPES: Readonly<
	Record<BitbucketSourceEntry['type'], RepositoryEntryType>
> = {
	commit_directory: RepositoryEntryType.DIRECTORY,
	commit_file: RepositoryEntryType.FILE,
};
const ENTRY_ATTRIBUTE = {
	SYMLINK: 'link',
	SUBMODULE: 'subrepository',
} as const;

@Injectable()
export class BitbucketClient implements GitOauthProviderClient {
	constructor(
		private readonly http: GitHttpService,
		private readonly tokens: GitTokenService
	) {}

	async account(
		provider: GitProvider,
		accessToken: string
	): Promise<GitAccount> {
		const [workspace = ''] = provider.namespaces;
		await this.http.json(
			pageUrl(workspace, { page: GIT_PAGE.FIRST }),
			accessToken,
			bitbucketRepositoriesSchema
		);
		const { data } = await this.http.json(
			new URL(USER_URL),
			accessToken,
			bitbucketUserSchema
		);
		return {
			account: data.nickname || data.display_name,
			accountId: data.uuid,
		};
	}

	async repositories(
		provider: GitProvider,
		query: GitPageQuery
	): Promise<GitPage<GitRepository>> {
		const { accessToken } = await this.tokens.accessToken(provider.id);
		const [workspace = ''] = provider.namespaces;
		const { data } = await this.http.json(
			pageUrl(workspace, query, { sort: '-updated_on' }),
			accessToken,
			bitbucketRepositoriesSchema
		);
		return {
			items: data.values.map((repository) => ({
				id: repository.uuid,
				name: repository.slug,
				owner: repositoryNameParts(repository.full_name).owner,
				fullName: repository.full_name,
				url: repository.links.html.href,
				defaultBranch: repository.mainbranch?.name ?? null,
			})),
			nextPage: data.next ? query.page + 1 : null,
		};
	}

	async branches(
		provider: GitProvider,
		repository: string,
		query: GitPageQuery
	): Promise<GitPage<GitBranch>> {
		const { accessToken } = await this.tokens.accessToken(provider.id);
		const { data } = await this.http.json(
			pageUrl(`${repository}/refs/branches`, query),
			accessToken,
			bitbucketBranchesSchema
		);
		return {
			items: data.values,
			nextPage: data.next ? query.page + 1 : null,
		};
	}

	async commitMessage(
		provider: GitProvider,
		repository: string,
		commit: string
	): Promise<string> {
		const { accessToken } = await this.tokens.accessToken(provider.id);
		const { data } = await this.http.json(
			new URL(`${API_URL}/${repository}/commit/${commit}`),
			accessToken,
			bitbucketCommitSchema
		);
		return data.message;
	}

	async changedFiles(
		provider: GitProvider,
		repository: string,
		from: string,
		to: string
	): Promise<string[] | null> {
		const { accessToken } = await this.tokens.accessToken(provider.id);
		const files: string[] = [];
		for (let page = 1; page <= GIT_PAGE.MAXIMUM_REQUESTS; page += 1) {
			const { data } = await this.http.json(
				pageUrl(`${repository}/diffstat/${to}..${from}`, { page }),
				accessToken,
				bitbucketDiffstatSchema
			);
			files.push(
				...data.values.flatMap((file) =>
					[file.new?.path, file.old?.path].filter((path) => path !== undefined)
				)
			);
			if (!data.next) return files;
		}
		return null;
	}

	async directory(
		provider: GitProvider,
		repository: string,
		commit: string,
		path: string
	): Promise<GitDirectory | null> {
		const { accessToken } = await this.tokens.accessToken(provider.id);
		const entries: GitDirectoryEntry[] = [];
		let url = sourceUrl(repository, commit, path && `${path}/`);
		url.search = new URLSearchParams({
			pagelen: String(GIT_PAGE.SIZE),
		}).toString();
		for (let page = 1; page <= GIT_PAGE.MAXIMUM_REQUESTS; page += 1) {
			const listed = await this.http.jsonIfFound(
				url,
				accessToken,
				bitbucketSourceSchema
			);
			if (!listed) return null;
			entries.push(...listed.data.values.map(toEntry));
			const next = listed.data.next && URL.parse(listed.data.next);
			if (!next) return { entries, truncated: false };
			if (next.origin !== url.origin) break;
			url = next;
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
		return this.http.file(sourceUrl(repository, commit, path), accessToken);
	}

	cloneCredentials(provider: GitProvider): Promise<GitHttpCredentials> {
		return this.tokens.cloneCredentials(provider);
	}
}

function sourceUrl(repository: string, commit: string, path: string): URL {
	return new URL(
		`${API_URL}/${repository}/src/${commit}/${encodedGitPath(path)}`
	);
}

function toEntry({
	path,
	type,
	size,
	attributes,
}: BitbucketSourceEntry): GitDirectoryEntry {
	return {
		name: posix.basename(path),
		type: entryType(type, attributes),
		size: size ?? null,
	};
}

function entryType(
	type: BitbucketSourceEntry['type'],
	attributes: BitbucketSourceEntry['attributes']
): RepositoryEntryType {
	if (attributes?.includes(ENTRY_ATTRIBUTE.SUBMODULE)) {
		return RepositoryEntryType.SUBMODULE;
	}
	if (attributes?.includes(ENTRY_ATTRIBUTE.SYMLINK)) {
		return RepositoryEntryType.SYMLINK;
	}
	return ENTRY_TYPES[type];
}

function pageUrl(
	path: string,
	{ search, page }: GitPageQuery,
	extra: Record<string, string> = {}
): URL {
	const url = new URL(`${API_URL}/${path}`);
	url.search = new URLSearchParams({
		...extra,
		pagelen: String(GIT_PAGE.SIZE),
		page: String(page),
		...(search && { q: `name ~ ${JSON.stringify(search)}` }),
	}).toString();
	return url;
}
