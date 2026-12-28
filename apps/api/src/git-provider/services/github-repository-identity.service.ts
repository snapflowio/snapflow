/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { errorMessage } from '../../common/utils/error/error.util';
import type { GitProvider } from '../entities/git-provider.entity';
import {
	adoptGithubRepository,
	otherGithubRepositoryIds,
	replaceGithubRepository,
} from '../queries/github-repository.query';
import { repositoryNameParts } from '../utils/git-namespace.util';
import { GitRepositoryService } from './git-repository.service';
import { GithubAppService } from './github-app.service';

@Injectable()
export class GithubRepositoryIdentityService {
	private readonly logger = new Logger(GithubRepositoryIdentityService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly apps: GithubAppService,
		private readonly repositories: GitRepositoryService
	) {}

	async adopt(
		provider: GitProvider,
		id: string,
		fullName: string
	): Promise<void> {
		const manager = this.entityManager.fork();
		const repository = { id, ...repositoryNameParts(fullName) };
		await adoptGithubRepository(manager, provider.id, repository);
		const others = await otherGithubRepositoryIds(
			manager,
			provider.id,
			repository
		);
		for (const other of others) {
			try {
				if (await this.isAccessible(provider, other)) continue;
				await replaceGithubRepository(manager, provider.id, other, repository);
			} catch (error) {
				this.logger.error(
					`Could not check whether ${fullName} of git provider ${provider.id} replaced repository ${other}: ${errorMessage(error)}`
				);
			}
		}
	}

	async replacement(
		provider: GitProvider,
		missingId: string,
		fullName: string
	): Promise<string | null> {
		const id = await this.repositories.githubRepositoryId(provider, fullName);
		if (!id || id === missingId) return null;
		await replaceGithubRepository(
			this.entityManager.fork(),
			provider.id,
			missingId,
			{ id, ...repositoryNameParts(fullName) }
		);
		return id;
	}

	private async isAccessible(
		provider: GitProvider,
		repositoryId: string
	): Promise<boolean> {
		try {
			await this.apps.installationToken(provider, {
				repositoryIds: [Number(repositoryId)],
			});
			return true;
		} catch (error) {
			if (error instanceof NotFoundException) return false;
			throw error;
		}
	}
}
