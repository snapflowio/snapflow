/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { GitProviderType } from '@snapflow/schemas/git-provider/enums/git-provider-type.enum';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { GITHUB_SETUP_ACTION } from '../constants/github.constants';
import type {
	CreateGithubAppDto,
	GithubAppRegistrationDto,
} from '../dto/git-provider.dto';
import type {
	GithubCreatedQuery,
	GithubInstalledQuery,
	OauthCallbackQuery,
} from '../dto/git-provider-callback.dto';
import type { GitProvider } from '../entities/git-provider.entity';
import { GIT_PROVIDER_ERRORS } from '../exceptions/git-provider.exception';
import { GitProviderStatePurpose } from '../schemas/git-provider-state.schema';
import {
	githubAppCreationUrl,
	githubInstallUrl,
} from '../utils/github-url.util';
import { GitHttpService } from './git-http.service';
import { GitOauthService } from './git-oauth.service';
import { GitProviderService } from './git-provider.service';
import { GitProviderCipher } from './git-provider-cipher.service';
import { GitProviderStateService } from './git-provider-state.service';
import { GitRepositoryService } from './git-repository.service';
import {
	GithubAppService,
	type GithubInstallation,
} from './github-app.service';

@Injectable()
export class GitConnectionService {
	constructor(
		private readonly providers: GitProviderService,
		private readonly states: GitProviderStateService,
		private readonly apps: GithubAppService,
		private readonly oauth: GitOauthService,
		private readonly repositories: GitRepositoryService,
		private readonly http: GitHttpService,
		private readonly cipher: GitProviderCipher
	) {}

	async registerGithubApp(
		authContext: OrganizationAuthContext,
		{ name, organization, url, sharedWithOrganization }: CreateGithubAppDto
	): Promise<GithubAppRegistrationDto> {
		await this.providers.assertCapacity(authContext.organizationId);
		await this.http.assertReachable(url);
		const providerId = randomUUID();
		const state = await this.states.issue(authContext, {
			purpose: GitProviderStatePurpose.GITHUB_MANIFEST,
			providerId,
			name: name ?? null,
			url,
			sharedWithOrganization,
		});
		return {
			action: githubAppCreationUrl(url, organization, state),
			manifest: this.apps.manifest(providerId),
		};
	}

	async githubAppCreated(
		authContext: OrganizationAuthContext,
		{ code, state }: GithubCreatedQuery
	): Promise<{ url: string; providerId: string }> {
		const { providerId, name, url, sharedWithOrganization } =
			await this.states.consume(
				authContext,
				GitProviderStatePurpose.GITHUB_MANIFEST,
				state
			);
		const app = await this.apps.convert(url, code);
		await this.providers.insert(authContext, {
			id: providerId,
			type: GitProviderType.GITHUB,
			name: name ?? app.name,
			url,
			sharedWithOrganization,
			clientId: app.id,
			appUrl: app.url,
			encryptedCredentials: this.cipher.sealGithubApp(
				{ id: providerId, organizationId: authContext.organizationId },
				app.credentials
			),
		});
		return {
			url: await this.installUrl(authContext, providerId, app.url),
			providerId,
		};
	}

	async githubAppInstalled(
		authContext: OrganizationAuthContext,
		{
			state,
			installation_id: installationId,
			setup_action: action,
		}: GithubInstalledQuery
	): Promise<GitProvider | null> {
		if (!state && action === GITHUB_SETUP_ACTION.UPDATE) return null;
		if (!state) throw GIT_PROVIDER_ERRORS.stateInvalid();
		const { providerId } = await this.states.consume(
			authContext,
			GitProviderStatePurpose.GITHUB_INSTALL,
			state
		);
		const provider = await this.providers.findManaged(authContext, providerId);
		if (action === GITHUB_SETUP_ACTION.REQUEST) return provider;
		if (!installationId) throw GIT_PROVIDER_ERRORS.installationInvalid();
		return this.saveInstallation(
			authContext,
			providerId,
			await this.apps.verifyInstallation(provider, installationId)
		);
	}

	async connect(
		authContext: OrganizationAuthContext,
		providerId: string
	): Promise<string | null> {
		const provider = await this.providers.findManaged(authContext, providerId);
		if (provider.type === GitProviderType.GITHUB) {
			return this.connectGithub(authContext, provider);
		}
		const codeVerifier = this.oauth.codeVerifier();
		const state = await this.states.issue(authContext, {
			purpose: GitProviderStatePurpose.OAUTH,
			providerId,
			codeVerifier,
		});
		return this.oauth.authorizationUrl(provider, state, codeVerifier);
	}

	async oauthAuthorized(
		authContext: OrganizationAuthContext,
		{ state, code, error, iss }: OauthCallbackQuery
	): Promise<GitProvider> {
		const { providerId, codeVerifier } = await this.states.consume(
			authContext,
			GitProviderStatePurpose.OAUTH,
			state
		);
		const provider = await this.providers.findManaged(authContext, providerId);
		const { type, clientId } = provider;
		if (type === GitProviderType.GITHUB) {
			throw GIT_PROVIDER_ERRORS.stateInvalid();
		}
		const { tokens, expiresAt } = await this.http.use(provider.url, () =>
			this.oauth.exchange(provider, {
				parameters: new URLSearchParams({
					state,
					...(code && { code }),
					...(error && { error }),
					...(iss && { iss }),
				}),
				state,
				codeVerifier,
			})
		);
		const { account, accountId } = await this.repositories.account(
			type,
			provider,
			tokens.accessToken
		);
		return this.providers.change(authContext, providerId, (current) => {
			if (current.clientId !== clientId) {
				throw GIT_PROVIDER_ERRORS.stateInvalid();
			}
			current.account = account;
			current.accountId = accountId;
			current.encryptedTokens = this.cipher.sealTokens(current, tokens);
			current.tokensExpireAt = expiresAt;
		});
	}

	private async connectGithub(
		authContext: OrganizationAuthContext,
		provider: GitProvider
	): Promise<string | null> {
		const installation = await this.apps.findInstallation(provider);
		if (installation) {
			await this.saveInstallation(authContext, provider.id, installation);
			return null;
		}
		if (!provider.appUrl) throw GIT_PROVIDER_ERRORS.installationInvalid();
		return this.installUrl(authContext, provider.id, provider.appUrl);
	}

	private async installUrl(
		authContext: OrganizationAuthContext,
		providerId: string,
		appUrl: string
	): Promise<string> {
		const state = await this.states.issue(authContext, {
			purpose: GitProviderStatePurpose.GITHUB_INSTALL,
			providerId,
		});
		return githubInstallUrl(appUrl, state);
	}

	private saveInstallation(
		authContext: OrganizationAuthContext,
		providerId: string,
		{ id, account, url }: GithubInstallation
	): Promise<GitProvider> {
		return this.providers.change(authContext, providerId, (provider) => {
			provider.installationId = id;
			provider.account = account;
			provider.installationUrl = url;
		});
	}
}
