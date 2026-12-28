/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { HttpStatus, Injectable } from '@nestjs/common';
import { GitProviderType } from '@snapflow/schemas/git-provider/enums/git-provider-type.enum';
import { pullRequestSchema } from '../../auto-deploy/schemas/pull-request.schema';
import { pullRequestEvent } from '../../auto-deploy/utils/pull-request.util';
import type { GitProvider } from '../../git-provider/entities/git-provider.entity';
import { GitPullRequestService } from '../../git-provider/services/git-pull-request.service';
import { GithubAppService } from '../../git-provider/services/github-app.service';
import { repositoryNameParts } from '../../git-provider/utils/git-namespace.util';
import {
	gitRequestError,
	responseStatus,
} from '../../git-provider/utils/git-request-error.util';
import { OPEN_PULL_REQUEST_STATE } from '../constants/preview-deployment.constants';
import { PullRequestAction } from '../enums/pull-request-action.enum';
import type { PullRequestEvent } from '../types/pull-request.types';
import { providerPullRequestEvent } from '../utils/pull-request-event.util';

@Injectable()
export class PullRequestStateService {
	constructor(
		private readonly apps: GithubAppService,
		private readonly pullRequests: GitPullRequestService
	) {}

	async findOpen(
		provider: GitProvider,
		repository: string,
		pullRequestNumber: number
	): Promise<PullRequestEvent | null> {
		if (provider.type !== GitProviderType.GITHUB) {
			const pullRequest = await this.pullRequests.pullRequest(
				provider.type,
				provider,
				{ repository, number: pullRequestNumber }
			);
			return pullRequest?.open
				? providerPullRequestEvent(pullRequest, {
						action: PullRequestAction.SYNCHRONIZE,
						repository,
						sender: null,
					})
				: null;
		}
		return this.findOpenOnGithub(provider, repository, pullRequestNumber);
	}

	private async findOpenOnGithub(
		provider: GitProvider,
		repository: string,
		pullRequestNumber: number
	): Promise<PullRequestEvent | null> {
		const { owner, name: repo } = repositoryNameParts(repository);
		const { rest } = await this.apps.installationClient(provider);
		try {
			const { data } = await rest.pulls.get({
				owner,
				repo,
				pull_number: pullRequestNumber,
			});
			if (data.state !== OPEN_PULL_REQUEST_STATE) return null;
			return pullRequestEvent(
				pullRequestSchema.parse({
					action: PullRequestAction.SYNCHRONIZE,
					repository: data.base.repo,
					pull_request: data,
				})
			);
		} catch (error) {
			if (responseStatus(error) === HttpStatus.NOT_FOUND) return null;
			throw gitRequestError(error, provider.url);
		}
	}
}
