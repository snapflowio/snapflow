/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import {
	type FilterQuery,
	ForeignKeyConstraintViolationException,
	LockMode,
	QueryOrder,
} from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { GIT_PROVIDER_LIMITS } from '@snapflow/schemas/git-provider/constants/git-provider.constants';
import { GitProviderType } from '@snapflow/schemas/git-provider/enums/git-provider-type.enum';
import { GIT_PROVIDER_CREATION_LOCK_NAMESPACE } from '../../common/constants/advisory-lock.constants';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { lockAdvisoryKey } from '../../infra/database/utils/advisory-lock.util';
import type {
	CreateGitProviderDto,
	UpdateGitProviderDto,
} from '../dto/git-provider.dto';
import { GitProvider } from '../entities/git-provider.entity';
import { GIT_PROVIDER_ERRORS } from '../exceptions/git-provider.exception';
import {
	isOrganizationManager,
	managesGitProvider,
} from '../utils/git-provider-access.util';
import { GitHttpService } from './git-http.service';
import { GitOauthService } from './git-oauth.service';
import { GitProviderCipher } from './git-provider-cipher.service';
import { GithubAppService } from './github-app.service';

type NewGitProvider = Pick<
	GitProvider,
	| 'id'
	| 'type'
	| 'name'
	| 'url'
	| 'clientId'
	| 'encryptedCredentials'
	| 'sharedWithOrganization'
> &
	Partial<Pick<GitProvider, 'namespaces' | 'appUrl'>>;

@Injectable()
export class GitProviderService {
	private readonly logger = new Logger(GitProviderService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly cipher: GitProviderCipher,
		private readonly http: GitHttpService,
		private readonly githubApp: GithubAppService,
		private readonly oauth: GitOauthService
	) {}

	list(authContext: OrganizationAuthContext): Promise<GitProvider[]> {
		return this.entityManager.find(GitProvider, visibleTo(authContext), {
			orderBy: { createdAt: QueryOrder.DESC, id: QueryOrder.DESC },
		});
	}

	findOne(
		authContext: OrganizationAuthContext,
		providerId: string
	): Promise<GitProvider> {
		return this.require(this.entityManager, {
			...visibleTo(authContext),
			id: providerId,
		});
	}

	async findManaged(
		authContext: OrganizationAuthContext,
		providerId: string
	): Promise<GitProvider> {
		const provider = await this.findOne(authContext, providerId);
		if (!managesGitProvider(authContext, provider)) {
			throw GIT_PROVIDER_ERRORS.forbidden();
		}
		return provider;
	}

	findInOrganization(
		organizationId: string,
		providerId: string
	): Promise<GitProvider> {
		return this.require(this.entityManager.fork(), {
			id: providerId,
			organizationId,
		});
	}

	findGithubApp(providerId: string): Promise<GitProvider | null> {
		return this.entityManager
			.fork()
			.findOne(GitProvider, { id: providerId, type: GitProviderType.GITHUB });
	}

	async create(
		authContext: OrganizationAuthContext,
		{ clientSecret, ...input }: CreateGitProviderDto
	): Promise<GitProvider> {
		await this.http.assertReachable(input.url);
		const id = randomUUID();
		const { organizationId } = authContext;
		return this.insert(authContext, {
			...input,
			id,
			encryptedCredentials: this.cipher.sealClientSecret(
				{ id, organizationId },
				clientSecret
			),
		});
	}

	insert(
		{ organizationId, userId }: OrganizationAuthContext,
		input: NewGitProvider
	): Promise<GitProvider> {
		return this.entityManager.transactional(async (manager) => {
			await lockAdvisoryKey(
				manager,
				organizationId,
				GIT_PROVIDER_CREATION_LOCK_NAMESPACE
			);
			await this.assertCapacity(organizationId, manager);
			const provider = manager.create(GitProvider, {
				...input,
				organizationId,
				createdBy: userId,
			});
			await manager.flush();
			return provider;
		});
	}

	async assertCapacity(
		organizationId: string,
		manager: EntityManager = this.entityManager
	): Promise<void> {
		const count = await manager.count(GitProvider, { organizationId });
		if (count >= GIT_PROVIDER_LIMITS.MAXIMUM_PER_ORGANIZATION) {
			throw GIT_PROVIDER_ERRORS.limitReached();
		}
	}

	update(
		authContext: OrganizationAuthContext,
		providerId: string,
		input: UpdateGitProviderDto
	): Promise<GitProvider> {
		return this.change(authContext, providerId, (provider) => {
			assertSupported(provider, input);
			provider.name = input.name ?? provider.name;
			provider.sharedWithOrganization =
				input.sharedWithOrganization ?? provider.sharedWithOrganization;
			provider.namespaces = input.namespaces ?? provider.namespaces;
			if (input.clientId && input.clientSecret) {
				provider.clientId = input.clientId;
				provider.encryptedCredentials = this.cipher.sealClientSecret(
					provider,
					input.clientSecret
				);
				provider.account = null;
				provider.accountId = null;
				provider.encryptedTokens = null;
				provider.tokensExpireAt = null;
			}
		});
	}

	change(
		authContext: OrganizationAuthContext,
		providerId: string,
		apply: (provider: GitProvider) => void
	): Promise<GitProvider> {
		return this.entityManager.transactional(async (manager) => {
			const provider = await this.requireManaged(
				manager,
				authContext,
				providerId
			);
			apply(provider);
			await manager.flush();
			return provider;
		});
	}

	async remove(
		authContext: OrganizationAuthContext,
		providerId: string
	): Promise<void> {
		await this.revokeAccess(
			await this.deleteRecord((manager) =>
				this.requireManaged(manager, authContext, providerId)
			)
		);
	}

	async removeFromOrganization(
		organizationId: string,
		providerId: string
	): Promise<void> {
		await this.revokeAccess(
			await this.deleteRecord((manager) =>
				this.require(
					manager,
					{ organizationId, id: providerId },
					LockMode.PESSIMISTIC_WRITE
				)
			)
		);
	}

	private async deleteRecord(
		find: (manager: EntityManager) => Promise<GitProvider>
	): Promise<GitProvider> {
		try {
			return await this.entityManager.transactional(async (manager) => {
				const provider = await find(manager);
				await manager.remove(provider).flush();
				return provider;
			});
		} catch (error) {
			throw error instanceof ForeignKeyConstraintViolationException
				? GIT_PROVIDER_ERRORS.inUse(error)
				: error;
		}
	}

	private async revokeAccess(provider: GitProvider): Promise<void> {
		try {
			await this.http.use(provider.url, () =>
				provider.type === GitProviderType.GITHUB
					? this.githubApp.uninstall(provider)
					: this.oauth.revoke(provider)
			);
		} catch (error) {
			this.logger.warn(
				`Deleted git provider ${provider.id}, but ${provider.url} did not revoke its access`,
				error
			);
		}
	}

	private async requireManaged(
		manager: EntityManager,
		authContext: OrganizationAuthContext,
		providerId: string
	): Promise<GitProvider> {
		const provider = await this.require(
			manager,
			{ ...visibleTo(authContext), id: providerId },
			LockMode.PESSIMISTIC_WRITE
		);
		if (!managesGitProvider(authContext, provider)) {
			throw GIT_PROVIDER_ERRORS.forbidden();
		}
		return provider;
	}

	private async require(
		manager: EntityManager,
		where: FilterQuery<GitProvider>,
		lockMode?: LockMode
	): Promise<GitProvider> {
		const provider = await manager.findOne(
			GitProvider,
			where,
			lockMode ? { lockMode } : {}
		);
		if (!provider) throw GIT_PROVIDER_ERRORS.notFound();
		return provider;
	}
}

function visibleTo(authContext: OrganizationAuthContext) {
	const { organizationId, userId } = authContext;
	return isOrganizationManager(authContext)
		? { organizationId }
		: {
				organizationId,
				$or: [{ createdBy: userId }, { sharedWithOrganization: true }],
			};
}

function assertSupported(
	{ type }: GitProvider,
	{ clientId, namespaces }: UpdateGitProviderDto
): void {
	if (type === GitProviderType.GITHUB && (clientId || namespaces)) {
		throw GIT_PROVIDER_ERRORS.unsupportedChange();
	}
	if (
		type === GitProviderType.BITBUCKET &&
		namespaces &&
		namespaces.length !== 1
	) {
		throw GIT_PROVIDER_ERRORS.workspaceRequired();
	}
}
