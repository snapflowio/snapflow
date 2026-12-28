/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import type * as z from 'zod';
import { GIT_PAGE } from '../../constants/git-provider.constants';
import {
	BITBUCKET_PULL_REQUEST,
	NO_PERMISSION,
	PERMISSION_READ_REFUSED,
} from '../../constants/pull-request.constants';
import type { GitProvider } from '../../entities/git-provider.entity';
import {
	bitbucketCommentSchema,
	bitbucketCommentsSchema,
	bitbucketCommitSchema,
	bitbucketDiffstatSchema,
	bitbucketPullRequestSchema,
	bitbucketRepositoryPermissionsSchema,
} from '../../schemas/bitbucket-api.schema';
import type {
	GitPullRequest,
	GitPullRequestAuthor,
	GitPullRequestClient,
	GitPullRequestReference,
	GitWritePermission,
} from '../../types/git-pull-request.types';
import { repositoryNameParts } from '../../utils/git-namespace.util';
import { bitbucketPullRequestId } from '../../utils/pull-request-id.util';
import { GitHttpService, GitWriteMethod } from '../git-http.service';
import { GitTokenService } from '../git-token.service';

const API_URL = 'https://api.bitbucket.org/2.0';

interface PagedValues<Item> {
	values: Item[];
	next?: string;
}

interface PageSearch<Item> {
	found: Item | null;
	complete: boolean;
}

@Injectable()
export class BitbucketPullRequestClient implements GitPullRequestClient {
	constructor(
		private readonly http: GitHttpService,
		private readonly tokens: GitTokenService
	) {}

	async pullRequest(
		provider: GitProvider,
		reference: GitPullRequestReference
	): Promise<GitPullRequest | null> {
		const { accessToken } = await this.tokens.accessToken(provider.id);
		const found = await this.http.jsonIfFound(
			pullRequestUrl(reference),
			accessToken,
			bitbucketPullRequestSchema
		);
		if (!found) return null;
		const { id, title, state, author, links, source, destination } = found.data;
		const head = source.commit?.hash ?? '';
		const commit = head
			? await this.http.jsonIfFound(
					new URL(
						`${API_URL}/repositories/${reference.repository}/commit/${head}`
					),
					accessToken,
					bitbucketCommitSchema
				)
			: null;
		return {
			id: bitbucketPullRequestId(destination.repository.uuid, id),
			number: id,
			title,
			url: links.html.href,
			author: {
				name: author.nickname || author.display_name,
				id: author.uuid,
			},
			baseBranch: destination.branch.name,
			branch: source.branch.name,
			commit: commit?.data.hash ?? head,
			fromFork: source.repository?.uuid !== destination.repository.uuid,
			labels: [],
			open: state === BITBUCKET_PULL_REQUEST.OPEN_STATE,
		};
	}

	async permission(
		provider: GitProvider,
		repository: string,
		{ id }: GitPullRequestAuthor
	): Promise<GitWritePermission> {
		if (id === null) return { level: null, canWrite: false };
		const { accessToken } = await this.tokens.accessToken(provider.id);
		const { owner: workspace, name: slug } = repositoryNameParts(repository);
		const url = new URL(
			`${API_URL}/workspaces/${encodeURIComponent(workspace)}/permissions/repositories/${encodeURIComponent(slug)}`
		);
		url.search = new URLSearchParams({
			q: `user.uuid=${JSON.stringify(id)}`,
		}).toString();
		const found = await this.http.jsonOrStatus(
			url,
			accessToken,
			bitbucketRepositoryPermissionsSchema,
			PERMISSION_READ_REFUSED
		);
		if (typeof found === 'number') return { level: null, canWrite: false };
		const level = found.data.values.at(0)?.permission ?? NO_PERMISSION;
		return {
			level,
			canWrite: BITBUCKET_PULL_REQUEST.WRITE_PERMISSIONS.has(level),
		};
	}

	async changedFiles(
		provider: GitProvider,
		reference: GitPullRequestReference
	): Promise<readonly string[] | null> {
		const { accessToken } = await this.tokens.accessToken(provider.id);
		const files = new Set<string>();
		const { complete } = await this.search(
			pullRequestUrl(reference, '/diffstat'),
			accessToken,
			bitbucketDiffstatSchema,
			(file) => {
				if (file.new) files.add(file.new.path);
				if (file.old) files.add(file.old.path);
				return false;
			}
		);
		return complete ? [...files] : null;
	}

	async findComment(
		provider: GitProvider,
		reference: GitPullRequestReference,
		marker: string
	): Promise<string | null> {
		const { accessToken } = await this.tokens.accessToken(provider.id);
		const { found } = await this.search(
			pullRequestUrl(reference, '/comments'),
			accessToken,
			bitbucketCommentsSchema,
			({ deleted, content, user }) =>
				!deleted &&
				(provider.accountId === null || user?.uuid === provider.accountId) &&
				(content.raw ?? '').includes(marker)
		);
		return found ? String(found.id) : null;
	}

	async createComment(
		provider: GitProvider,
		reference: GitPullRequestReference,
		body: string
	): Promise<string> {
		const { accessToken } = await this.tokens.accessToken(provider.id);
		const comment = await this.http.write(
			pullRequestUrl(reference, '/comments'),
			accessToken,
			{ method: GitWriteMethod.POST, body: { content: { raw: body } } },
			bitbucketCommentSchema
		);
		return String(comment.id);
	}

	async updateComment(
		provider: GitProvider,
		reference: GitPullRequestReference,
		commentId: string,
		body: string
	): Promise<boolean> {
		const { accessToken } = await this.tokens.accessToken(provider.id);
		const updated = await this.http.writeIfFound(
			pullRequestUrl(reference, `/comments/${encodeURIComponent(commentId)}`),
			accessToken,
			{ method: GitWriteMethod.PUT, body: { content: { raw: body } } },
			bitbucketCommentSchema
		);
		return updated !== null;
	}

	private async search<Item>(
		first: URL,
		accessToken: string,
		schema: z.ZodType<PagedValues<Item>>,
		matches: (item: Item) => boolean
	): Promise<PageSearch<Item>> {
		let url = first;
		url.search = new URLSearchParams({
			pagelen: String(GIT_PAGE.SIZE),
		}).toString();
		for (
			let page = GIT_PAGE.FIRST;
			page <= GIT_PAGE.MAXIMUM_REQUESTS;
			page += 1
		) {
			const { data } = await this.http.json(url, accessToken, schema);
			const found = data.values.find(matches);
			if (found) return { found, complete: true };
			const next = data.next ? URL.parse(data.next) : null;
			if (!next) return { found: null, complete: true };
			if (next.origin !== url.origin) break;
			url = next;
		}
		return { found: null, complete: false };
	}
}

function pullRequestUrl(
	{ repository, number }: GitPullRequestReference,
	suffix = ''
): URL {
	return new URL(
		`${API_URL}/repositories/${repository}/pullrequests/${number}${suffix}`
	);
}
