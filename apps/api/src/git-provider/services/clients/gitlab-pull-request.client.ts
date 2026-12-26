/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { GIT_PAGE } from '../../constants/git-provider.constants';
import {
	GITLAB_PULL_REQUEST,
	NO_PERMISSION,
} from '../../constants/pull-request.constants';
import type { GitProvider } from '../../entities/git-provider.entity';
import {
	gitlabDiffsSchema,
	gitlabMemberSchema,
	gitlabMergeRequestSchema,
	gitlabNoteSchema,
	gitlabNotesSchema,
} from '../../schemas/gitlab-api.schema';
import type {
	GitPullRequest,
	GitPullRequestAuthor,
	GitPullRequestClient,
	GitPullRequestReference,
	GitWritePermission,
} from '../../types/git-pull-request.types';
import { GitHttpService, GitWriteMethod } from '../git-http.service';
import { GitTokenService } from '../git-token.service';

const API_PATH = '/api/v4';

@Injectable()
export class GitlabPullRequestClient implements GitPullRequestClient {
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
			mergeRequestUrl(provider, reference),
			accessToken,
			gitlabMergeRequestSchema
		);
		if (!found) return null;
		const { data } = found;
		return {
			id: String(data.id),
			number: data.iid,
			title: data.title,
			url: data.web_url,
			author: { name: data.author.username, id: String(data.author.id) },
			baseBranch: data.target_branch,
			branch: data.source_branch,
			commit: data.sha,
			fromFork: data.source_project_id !== data.target_project_id,
			labels: data.labels,
			open: data.state === GITLAB_PULL_REQUEST.OPEN_STATE,
		};
	}

	async permission(
		provider: GitProvider,
		repository: string,
		{ id }: GitPullRequestAuthor
	): Promise<GitWritePermission> {
		if (id === null) return { level: null, canWrite: false };
		const { accessToken } = await this.tokens.accessToken(provider.id);
		const member = await this.http.jsonIfFound(
			apiUrl(
				provider,
				`${projectPath(repository)}/members/all/${encodeURIComponent(id)}`
			),
			accessToken,
			gitlabMemberSchema
		);
		if (!member) return { level: NO_PERMISSION, canWrite: false };
		const accessLevel = member.data.access_level;
		return {
			level:
				GITLAB_PULL_REQUEST.ACCESS_LEVELS.get(accessLevel) ??
				String(accessLevel),
			canWrite: accessLevel >= GITLAB_PULL_REQUEST.WRITE_ACCESS_LEVEL,
		};
	}

	async changedFiles(
		provider: GitProvider,
		reference: GitPullRequestReference
	): Promise<readonly string[] | null> {
		const { accessToken } = await this.tokens.accessToken(provider.id);
		const files = new Set<string>();
		for (
			let page = GIT_PAGE.FIRST;
			page <= GIT_PAGE.MAXIMUM_REQUESTS;
			page += 1
		) {
			const listed = await this.http.jsonIfFound(
				mergeRequestUrl(provider, reference, '/diffs', pageQuery(page)),
				accessToken,
				gitlabDiffsSchema
			);
			if (!listed) return null;
			for (const { old_path: before, new_path: after } of listed.data) {
				files.add(before);
				files.add(after);
			}
			if (!listed.hasNext) return [...files];
		}
		return null;
	}

	async findComment(
		provider: GitProvider,
		reference: GitPullRequestReference,
		marker: string
	): Promise<string | null> {
		const { accessToken } = await this.tokens.accessToken(provider.id);
		for (
			let page = GIT_PAGE.FIRST;
			page <= GIT_PAGE.MAXIMUM_REQUESTS;
			page += 1
		) {
			const { data, hasNext } = await this.http.json(
				mergeRequestUrl(provider, reference, '/notes', pageQuery(page)),
				accessToken,
				gitlabNotesSchema
			);
			const note = data.find(
				({ body, system, author }) =>
					!system &&
					body.includes(marker) &&
					(provider.account === null || author.username === provider.account)
			);
			if (note) return String(note.id);
			if (!hasNext) return null;
		}
		return null;
	}

	async createComment(
		provider: GitProvider,
		reference: GitPullRequestReference,
		body: string
	): Promise<string> {
		const { accessToken } = await this.tokens.accessToken(provider.id);
		const note = await this.http.write(
			mergeRequestUrl(provider, reference, '/notes'),
			accessToken,
			{ method: GitWriteMethod.POST, body: { body } },
			gitlabNoteSchema
		);
		return String(note.id);
	}

	async updateComment(
		provider: GitProvider,
		reference: GitPullRequestReference,
		commentId: string,
		body: string
	): Promise<boolean> {
		const { accessToken } = await this.tokens.accessToken(provider.id);
		const note = await this.http.writeIfFound(
			mergeRequestUrl(
				provider,
				reference,
				`/notes/${encodeURIComponent(commentId)}`
			),
			accessToken,
			{ method: GitWriteMethod.PUT, body: { body } },
			gitlabNoteSchema
		);
		return note !== null;
	}
}

function projectPath(repository: string): string {
	return `/projects/${encodeURIComponent(repository)}`;
}

function mergeRequestUrl(
	provider: GitProvider,
	{ repository, number }: GitPullRequestReference,
	suffix = '',
	query: Record<string, string> = {}
): URL {
	return apiUrl(
		provider,
		`${projectPath(repository)}/merge_requests/${number}${suffix}`,
		query
	);
}

function pageQuery(page: number): Record<string, string> {
	return { per_page: String(GIT_PAGE.SIZE), page: String(page) };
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
