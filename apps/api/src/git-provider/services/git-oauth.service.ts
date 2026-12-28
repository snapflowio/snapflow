/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { GitProviderType } from '@snapflow/schemas/git-provider/enums/git-provider-type.enum';
import {
	AuthorizationResponseError,
	type AuthorizationServer,
	authorizationCodeGrantRequest,
	type Client,
	type ClientAuth,
	ClientSecretBasic,
	ClientSecretPost,
	calculatePKCECodeChallenge,
	customFetch,
	generateRandomCodeVerifier,
	OperationProcessingError,
	processAuthorizationCodeResponse,
	processRefreshTokenResponse,
	processRevocationResponse,
	ResponseBodyError,
	refreshTokenGrantRequest,
	revocationRequest,
	type TokenEndpointResponse,
	validateAuthResponse,
	WWWAuthenticateChallengeError,
} from 'oauth4webapi';
import { addSeconds } from '../../common/utils/time.util';
import { GIT_TOKEN } from '../constants/git-provider.constants';
import {
	ACCESS_DENIED_ERROR,
	OAUTH_PROVIDER,
	PKCE_CHALLENGE_METHOD,
	REVOKED_GRANT_ERRORS,
} from '../constants/oauth-provider.constants';
import type { GitProvider } from '../entities/git-provider.entity';
import { GIT_PROVIDER_ERRORS } from '../exceptions/git-provider.exception';
import type { GitProviderTokens } from '../schemas/git-provider-secret.schema';
import { GitHttpService } from './git-http.service';
import { GitProviderCipher } from './git-provider-cipher.service';
import { GitProviderUrlService } from './git-provider-url.service';

export interface IssuedGitTokens {
	tokens: GitProviderTokens;
	expiresAt: Date;
}

interface AuthorizationCallback {
	parameters: URLSearchParams;
	state: string;
	codeVerifier: string;
}

interface OauthSession {
	server: AuthorizationServer;
	client: Client;
	authentication: ClientAuth;
}

const ERROR_CODE_PATTERN = /^[\w.-]{1,64}$/;

const REASON = {
	CLIENT: 'it refused the client ID or the client secret',
	UNREADABLE: 'its answer does not follow the OAuth standard',
	NO_REFRESH_TOKEN: 'it did not issue a refresh token',
} as const;

export function oauthSettings(type: GitProvider['type']) {
	if (type === GitProviderType.GITHUB) {
		throw new TypeError('GitHub providers do not use OAuth');
	}
	return OAUTH_PROVIDER[type];
}

@Injectable()
export class GitOauthService {
	constructor(
		private readonly http: GitHttpService,
		private readonly cipher: GitProviderCipher,
		private readonly urls: GitProviderUrlService
	) {}

	codeVerifier(): string {
		return generateRandomCodeVerifier();
	}

	async authorizationUrl(
		provider: GitProvider,
		state: string,
		codeVerifier: string
	): Promise<string> {
		const { authorizePath, requestsScopes, scopes } = oauthSettings(
			provider.type
		);
		const url = new URL(`${provider.url}${authorizePath}`);
		url.search = new URLSearchParams({
			client_id: provider.clientId,
			redirect_uri: this.urls.oauthCallback,
			response_type: 'code',
			state,
			...(requestsScopes && { scope: scopes.join(' ') }),
			code_challenge: await calculatePKCECodeChallenge(codeVerifier),
			code_challenge_method: PKCE_CHALLENGE_METHOD,
		}).toString();
		return url.href;
	}

	async exchange(
		provider: GitProvider,
		{ parameters, state, codeVerifier }: AuthorizationCallback
	): Promise<IssuedGitTokens> {
		const { server, client, authentication } = this.session(provider);
		try {
			const callback = validateAuthResponse(server, client, parameters, state);
			const response = await authorizationCodeGrantRequest(
				server,
				client,
				authentication,
				callback,
				this.urls.oauthCallback,
				codeVerifier,
				{ [customFetch]: this.http.fetch }
			);
			const issued = await processAuthorizationCodeResponse(
				server,
				client,
				response
			);
			if (!issued.refresh_token) {
				throw GIT_PROVIDER_ERRORS.authorizationFailed(
					new URL(provider.url).host,
					REASON.NO_REFRESH_TOKEN
				);
			}
			return issuedTokens(issued, issued.refresh_token);
		} catch (error) {
			throw this.failure(provider, error);
		}
	}

	async refresh(
		provider: GitProvider,
		{ refreshToken }: GitProviderTokens
	): Promise<IssuedGitTokens | null> {
		const { server, client, authentication } = this.session(provider);
		try {
			const response = await refreshTokenGrantRequest(
				server,
				client,
				authentication,
				refreshToken,
				{ [customFetch]: this.http.fetch }
			);
			const issued = await processRefreshTokenResponse(
				server,
				client,
				response
			);
			return issuedTokens(issued, issued.refresh_token ?? refreshToken);
		} catch (error) {
			if (
				error instanceof ResponseBodyError &&
				REVOKED_GRANT_ERRORS.has(error.error)
			) {
				return null;
			}
			throw this.failure(provider, error);
		}
	}

	async revoke(provider: GitProvider): Promise<void> {
		const { revokePath } = oauthSettings(provider.type);
		if (!revokePath || provider.encryptedTokens === null) return;
		const { server, client, authentication } = this.session(provider);
		try {
			await processRevocationResponse(
				await revocationRequest(
					{ ...server, revocation_endpoint: `${provider.url}${revokePath}` },
					client,
					authentication,
					this.cipher.tokens(provider).refreshToken,
					{ [customFetch]: this.http.fetch }
				)
			);
		} catch (error) {
			throw this.failure(provider, error);
		}
	}

	private session(provider: GitProvider): OauthSession {
		const { tokenPath, usesBasicAuthentication } = oauthSettings(provider.type);
		const secret = this.cipher.clientSecret(provider);
		return {
			server: {
				issuer: provider.url,
				token_endpoint: `${provider.url}${tokenPath}`,
			},
			client: { client_id: provider.clientId },
			authentication: usesBasicAuthentication
				? ClientSecretBasic(secret)
				: ClientSecretPost(secret),
		};
	}

	private failure({ url }: GitProvider, error: unknown): unknown {
		const { host } = new URL(url);
		if (
			error instanceof AuthorizationResponseError &&
			error.error === ACCESS_DENIED_ERROR
		) {
			return GIT_PROVIDER_ERRORS.authorizationDenied();
		}
		if (
			error instanceof AuthorizationResponseError ||
			error instanceof ResponseBodyError
		) {
			return GIT_PROVIDER_ERRORS.authorizationFailed(
				host,
				ERROR_CODE_PATTERN.test(error.error) ? error.error : REASON.UNREADABLE
			);
		}
		if (error instanceof WWWAuthenticateChallengeError) {
			return GIT_PROVIDER_ERRORS.authorizationFailed(host, REASON.CLIENT);
		}
		return error instanceof OperationProcessingError
			? GIT_PROVIDER_ERRORS.authorizationFailed(host, REASON.UNREADABLE)
			: error;
	}
}

function issuedTokens(
	{ access_token: accessToken, expires_in: lifetime }: TokenEndpointResponse,
	refreshToken: string
): IssuedGitTokens {
	return {
		tokens: { accessToken, refreshToken },
		expiresAt: addSeconds(
			new Date(),
			lifetime ?? GIT_TOKEN.DEFAULT_LIFETIME_SECONDS
		),
	};
}
