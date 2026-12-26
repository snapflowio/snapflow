/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { HttpStatus, Injectable } from '@nestjs/common';
import { GIT_PAGE } from '../../constants/git-provider.constants';
import {
	GITEA_PULL_REQUEST,
	NO_PERMISSION,
	PERMISSION_READ_REFUSED,
} from '../../constants/pull-request.constants';
import type { GitProvider } from '../../entities/git-provider.entity';
import {
	giteaChangedFilesSchema,
	giteaCommentSchema,
	giteaCommentsSchema,
	giteaPermissionSchema,
	giteaPullRequestSchema,
} from '../../schemas/gitea-api.schema';
import type {
	GitPullRequest,
	GitPullRequestAuthor,
	GitPullRequestClient,
	GitPullRequestReference,
	GitWritePermission,
} from '../../types/git-pull-request.types';
import { GitHttpService, GitWriteMethod } from '../git-http.service';
import { GitTokenService } from '../git-token.service';

const API_PATH = '/api/v1';

@Injectable()
export class GiteaPullRequestClient implements GitPullRequestClient {
	constructor(
		private readonly http: GitHttpService,
		private readonly tokens: GitTokenService
	) {}

	async pullRequest(
		provider: GitProvider,
		{ repository, number }: GitPullRequestReference
	): Promise<GitPullRequest | null> {
		const { accessToken } = await this.tokens.accessToken(provider.id);
		const found = await this.http.jsonIfFound(
			repositoryUrl(provider, repository, `/pulls/${number}`),
			accessToken,
			giteaPullRequestSchema
		);
		if (!found) return null;
		const {
			id,
			title,
			html_url: url,
			state,
			user,
			labels,
			head,
			base,
		} = found.data;
		return {
			id: String(id),
			number: found.data.number,
			title,
			url,
			author: { name: user.login, id: null },
			baseBranch: base.ref,
			branch: head.ref,
			commit: head.sha,
			fromFork:
				head.repo_id !== base.repo_id ||
				head.ref.startsWith(GITEA_PULL_REQUEST.AGIT_REF_PREFIX),
			labels: (labels ?? []).map(({ name }) => name),
			open: state === GITEA_PULL_REQUEST.OPEN_STATE,
		};
	}

	async permission(
		provider: GitProvider,
		repository: string,
		{ name }: GitPullRequestAuthor
	): Promise<GitWritePermission> {
		const { accessToken } = await this.tokens.accessToken(provider.id);
		const found = await this.http.jsonOrStatus(
			repositoryUrl(
				provider,
				repository,
				`/collaborators/${encodeURIComponent(name)}/permission`
			),
			accessToken,
			giteaPermissionSchema,
			PERMISSION_READ_REFUSED
		);
		if (found === HttpStatus.NOT_FOUND) {
			return { level: NO_PERMISSION, canWrite: false };
		}
		if (typeof found === 'number') return { level: null, canWrite: false };
		const { permission } = found.data;
		return {
			level: permission,
			canWrite: GITEA_PULL_REQUEST.WRITE_PERMISSIONS.has(permission),
		};
	}

	async changedFiles(
		provider: GitProvider,
		{ repository, number }: GitPullRequestReference
	): Promise<readonly string[] | null> {
		const { accessToken } = await this.tokens.accessToken(provider.id);
		const files = new Set<string>();
		for (
			let page = GIT_PAGE.FIRST;
			page <= GIT_PAGE.MAXIMUM_REQUESTS;
			page += 1
		) {
			const listed = await this.http.jsonIfFound(
				repositoryUrl(provider, repository, `/pulls/${number}/files`, {
					limit: String(GIT_PAGE.GITEA_SIZE),
					page: String(page),
				}),
				accessToken,
				giteaChangedFilesSchema
			);
			if (!listed) return null;
			for (const { filename, previous_filename: previous } of listed.data) {
				files.add(filename);
				if (previous) files.add(previous);
			}
			if (!listed.hasNext) return [...files];
		}
		return null;
	}

	async findComment(
		provider: GitProvider,
		{ repository, number }: GitPullRequestReference,
		marker: string
	): Promise<string | null> {
		const { accessToken } = await this.tokens.accessToken(provider.id);
		const { data } = await this.http.json(
			repositoryUrl(provider, repository, `/issues/${number}/comments`),
			accessToken,
			giteaCommentsSchema
		);
		const comment = data.find(
			({ body, user }) =>
				body.includes(marker) &&
				(provider.account === null || user.login === provider.account)
		);
		return comment ? String(comment.id) : null;
	}

	async createComment(
		provider: GitProvider,
		{ repository, number }: GitPullRequestReference,
		body: string
	): Promise<string> {
		const { accessToken } = await this.tokens.accessToken(provider.id);
		const comment = await this.http.write(
			repositoryUrl(provider, repository, `/issues/${number}/comments`),
			accessToken,
			{ method: GitWriteMethod.POST, body: { body } },
			giteaCommentSchema
		);
		return String(comment.id);
	}

	async updateComment(
		provider: GitProvider,
		{ repository }: GitPullRequestReference,
		commentId: string,
		body: string
	): Promise<boolean> {
		const { accessToken } = await this.tokens.accessToken(provider.id);
		const updated = await this.http.writeIfFound(
			repositoryUrl(
				provider,
				repository,
				`/issues/comments/${encodeURIComponent(commentId)}`
			),
			accessToken,
			{ method: GitWriteMethod.PATCH, body: { body } },
			giteaCommentSchema.nullable()
		);
		return updated !== null;
	}
}

function repositoryUrl(
	provider: GitProvider,
	repository: string,
	path: string,
	query: Record<string, string> = {}
): URL {
	const url = new URL(`${provider.url}${API_PATH}/repos/${repository}${path}`);
	url.search = new URLSearchParams(query).toString();
	return url;
}
