/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { addSeconds } from '../../common/utils/time.util';
import { RedisLockProvider } from '../../infra/redis/providers/redis-lock.provider';
import { GIT_TOKEN } from '../constants/git-provider.constants';
import { GitProvider } from '../entities/git-provider.entity';
import { GIT_PROVIDER_ERRORS } from '../exceptions/git-provider.exception';
import type { GitHttpCredentials } from '../types/git-provider.types';
import { GitHttpService } from './git-http.service';
import { GitOauthService, oauthSettings } from './git-oauth.service';
import { GitProviderCipher } from './git-provider-cipher.service';

export interface GitAccessToken {
	accessToken: string;
	expiresAt: Date;
}

@Injectable()
export class GitTokenService {
	private readonly logger = new Logger(GitTokenService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly locks: RedisLockProvider,
		private readonly oauth: GitOauthService,
		private readonly http: GitHttpService,
		private readonly cipher: GitProviderCipher
	) {}

	async accessToken(providerId: string): Promise<GitAccessToken> {
		const current = this.usableToken(await this.load(providerId));
		if (current) return current;
		const lease = await this.locks.acquireWithin(
			`${GIT_TOKEN.LOCK_PREFIX}:${providerId}`,
			GIT_TOKEN.LOCK_TTL_SECONDS,
			GIT_TOKEN.LOCK_WAIT_MILLISECONDS
		);
		if (!lease) throw GIT_PROVIDER_ERRORS.busy();
		return this.locks.holding(lease, async () => {
			const provider = await this.load(providerId);
			return this.usableToken(provider) ?? this.refresh(provider);
		});
	}

	async cloneCredentials(provider: GitProvider): Promise<GitHttpCredentials> {
		const { accessToken, expiresAt } = await this.accessToken(provider.id);
		return {
			username: oauthSettings(provider.type).tokenUsername,
			password: accessToken,
			expiresAt,
		};
	}

	private async load(providerId: string): Promise<GitProvider> {
		const provider = await this.entityManager
			.fork()
			.findOne(GitProvider, { id: providerId });
		if (!provider) throw GIT_PROVIDER_ERRORS.notFound();
		return provider;
	}

	private usableToken(provider: GitProvider): GitAccessToken | null {
		const { accessToken } = this.cipher.tokens(provider);
		const { tokensExpireAt: expiresAt } = provider;
		const refreshAt = addSeconds(new Date(), GIT_TOKEN.REFRESH_MARGIN_SECONDS);
		return expiresAt && expiresAt > refreshAt
			? { accessToken, expiresAt }
			: null;
	}

	private async refresh(provider: GitProvider): Promise<GitAccessToken> {
		const issued = await this.http.use(provider.url, () =>
			this.oauth.refresh(provider, this.cipher.tokens(provider))
		);
		const replaced = await this.entityManager.fork().nativeUpdate(
			GitProvider,
			{ id: provider.id, encryptedTokens: provider.encryptedTokens },
			{
				encryptedTokens:
					issued && this.cipher.sealTokens(provider, issued.tokens),
				tokensExpireAt: issued?.expiresAt ?? null,
			}
		);
		if (!issued) {
			this.logger.warn(
				`Git provider ${provider.id} refused its refresh token and must be connected again`
			);
			throw GIT_PROVIDER_ERRORS.notConnected();
		}
		if (replaced === 0) throw GIT_PROVIDER_ERRORS.busy();
		return {
			accessToken: issued.tokens.accessToken,
			expiresAt: issued.expiresAt,
		};
	}
}
