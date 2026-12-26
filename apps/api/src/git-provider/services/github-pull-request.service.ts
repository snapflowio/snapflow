/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { HttpStatus, Injectable } from '@nestjs/common';
import {
	GITHUB_BOT_USER_TYPE,
	GITHUB_COMMENTS_PER_PAGE,
	GITHUB_NO_PERMISSION,
	GITHUB_PULL_REQUEST_FILES,
} from '../constants/github.constants';
import type { GitProvider } from '../entities/git-provider.entity';
import { repositoryNameParts } from '../utils/git-namespace.util';
import { responseStatus } from '../utils/git-request-error.util';
import { GitHttpService } from './git-http.service';
import { GithubAppService } from './github-app.service';

@Injectable()
export class GithubPullRequestService {
	constructor(
		private readonly apps: GithubAppService,
		private readonly http: GitHttpService
	) {}

	async permission(
		provider: GitProvider,
		repository: string,
		username: string
	): Promise<string> {
		const { owner, name: repo } = repositoryNameParts(repository);
		const { rest } = await this.apps.installationClient(provider);
		return this.http.use(provider.url, async () => {
			try {
				const { data } = await rest.repos.getCollaboratorPermissionLevel({
					owner,
					repo,
					username,
				});
				return data.permission;
			} catch (error) {
				if (responseStatus(error) === HttpStatus.NOT_FOUND) {
					return GITHUB_NO_PERMISSION;
				}
				throw error;
			}
		});
	}

	async changedFiles(
		provider: GitProvider,
		repository: string,
		pullRequestNumber: number
	): Promise<readonly string[] | null> {
		const { owner, name: repo } = repositoryNameParts(repository);
		const client = await this.apps.installationClient(provider);
		return this.http.use(provider.url, async () => {
			const files = await client.paginate(client.rest.pulls.listFiles, {
				owner,
				repo,
				pull_number: pullRequestNumber,
				per_page: GITHUB_PULL_REQUEST_FILES.PER_PAGE,
			});
			if (files.length >= GITHUB_PULL_REQUEST_FILES.LISTED_MAXIMUM) return null;
			return files.flatMap(
				({ filename, previous_filename: previousFilename }) =>
					previousFilename ? [filename, previousFilename] : [filename]
			);
		});
	}

	async createComment(
		provider: GitProvider,
		repository: string,
		pullRequestNumber: number,
		body: string
	): Promise<string> {
		const { owner, name: repo } = repositoryNameParts(repository);
		const { rest } = await this.apps.installationClient(provider);
		return this.http.use(provider.url, async () => {
			const { data } = await rest.issues.createComment({
				owner,
				repo,
				issue_number: pullRequestNumber,
				body,
			});
			return String(data.id);
		});
	}

	async updateComment(
		provider: GitProvider,
		repository: string,
		commentId: string,
		body: string
	): Promise<boolean> {
		const { owner, name: repo } = repositoryNameParts(repository);
		const { rest } = await this.apps.installationClient(provider);
		return this.http.use(provider.url, async () => {
			try {
				await rest.issues.updateComment({
					owner,
					repo,
					comment_id: Number(commentId),
					body,
				});
				return true;
			} catch (error) {
				if (responseStatus(error) === HttpStatus.NOT_FOUND) return false;
				throw error;
			}
		});
	}

	async findComment(
		provider: GitProvider,
		repository: string,
		pullRequestNumber: number,
		marker: string
	): Promise<string | null> {
		const { owner, name: repo } = repositoryNameParts(repository);
		const client = await this.apps.installationClient(provider);
		return this.http.use(provider.url, async () => {
			const pages = client.paginate.iterator(client.rest.issues.listComments, {
				owner,
				repo,
				issue_number: pullRequestNumber,
				per_page: GITHUB_COMMENTS_PER_PAGE,
			});
			for await (const { data } of pages) {
				const comment = data.find(
					({ body, user }) =>
						user?.type === GITHUB_BOT_USER_TYPE && body?.includes(marker)
				);
				if (comment) return String(comment.id);
			}
			return null;
		});
	}
}
