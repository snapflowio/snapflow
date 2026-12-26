/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomBytes } from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import { createAppAuth } from '@octokit/auth-app';
import { Octokit } from '@octokit/rest';
import { addSeconds } from '../../common/utils/time.util';
import { GIT_REQUEST, GIT_TOKEN } from '../constants/git-provider.constants';
import { GITHUB_APP } from '../constants/github.constants';
import type { GitProvider } from '../entities/git-provider.entity';
import { GIT_PROVIDER_ERRORS } from '../exceptions/git-provider.exception';
import type { GithubAppCredentials } from '../schemas/git-provider-secret.schema';
import {
	isRateLimited,
	nullWhenMissing,
	responseStatus,
} from '../utils/git-request-error.util';
import { githubApiUrl } from '../utils/github-url.util';
import { GitHttpService } from './git-http.service';
import { GitProviderCipher } from './git-provider-cipher.service';
import { GitProviderUrlService } from './git-provider-url.service';

export interface CreatedGithubApp {
	id: string;
	name: string;
	url: string;
	credentials: GithubAppCredentials;
}

export interface GithubInstallation {
	id: string;
	account: string | null;
	url: string;
}

export interface InstallationScope {
	repositoryIds?: number[];
	repositoryNames?: string[];
	permissions?: Record<string, string>;
}

interface GithubInstallationToken {
	token: string;
	expiresAt: Date;
}

const UNUSABLE_INSTALLATION_STATUSES: ReadonlySet<number> = new Set([
	HttpStatus.UNAUTHORIZED,
	HttpStatus.FORBIDDEN,
	HttpStatus.NOT_FOUND,
]);

const REASON = {
	INCOMPLETE: 'the app has no webhook secret',
	FOREIGN_URL: 'the app belongs to another server',
} as const;

const SILENT_LOG = {
	debug: () => undefined,
	info: () => undefined,
	warn: () => undefined,
	error: () => undefined,
};

@Injectable()
export class GithubAppService {
	private readonly apiTokens = new Map<string, GithubInstallationToken>();

	constructor(
		private readonly http: GitHttpService,
		private readonly cipher: GitProviderCipher,
		private readonly urls: GitProviderUrlService
	) {}

	manifest(providerId: string): string {
		const suffix = randomBytes(GITHUB_APP.NAME_SUFFIX_BYTES).toString('hex');
		return JSON.stringify({
			name: `${GITHUB_APP.NAME_PREFIX}-${Temporal.Now.plainDateISO('UTC')}-${suffix}`,
			url: new URL(this.urls.githubCreated).origin,
			hook_attributes: {
				url: this.urls.githubWebhook(providerId),
				active: true,
			},
			redirect_url: this.urls.githubCreated,
			setup_url: this.urls.githubInstalled,
			setup_on_update: true,
			public: false,
			request_oauth_on_install: false,
			default_permissions: GITHUB_APP.PERMISSIONS,
			default_events: GITHUB_APP.EVENTS,
		});
	}

	async convert(serverUrl: string, code: string): Promise<CreatedGithubApp> {
		const { data } = await this.http.use(serverUrl, () =>
			this.octokit(serverUrl).rest.apps.createFromManifest({ code })
		);
		const { host, origin } = new URL(serverUrl);
		if (!data.webhook_secret) {
			throw GIT_PROVIDER_ERRORS.authorizationFailed(host, REASON.INCOMPLETE);
		}
		if (URL.parse(data.html_url)?.origin !== origin) {
			throw GIT_PROVIDER_ERRORS.authorizationFailed(host, REASON.FOREIGN_URL);
		}
		return {
			id: String(data.id),
			name: data.name,
			url: data.html_url,
			credentials: {
				privateKey: data.pem,
				webhookSecret: data.webhook_secret,
			},
		};
	}

	async findInstallation(
		provider: GitProvider
	): Promise<GithubInstallation | null> {
		const { data } = await this.http.use(provider.url, () =>
			this.app(provider).rest.apps.listInstallations()
		);
		const installation = data.find(({ suspended_at }) => !suspended_at);
		return installation ? toInstallation(installation) : null;
	}

	async verifyInstallation(
		provider: GitProvider,
		installationId: number
	): Promise<GithubInstallation> {
		return this.http.use(provider.url, async () => {
			try {
				const { data } = await this.app(provider).rest.apps.getInstallation({
					installation_id: installationId,
				});
				if (String(data.app_id) !== provider.clientId) {
					throw GIT_PROVIDER_ERRORS.installationInvalid();
				}
				return toInstallation(data);
			} catch (error) {
				throw responseStatus(error) === HttpStatus.NOT_FOUND
					? GIT_PROVIDER_ERRORS.installationInvalid()
					: error;
			}
		});
	}

	async uninstall(provider: GitProvider): Promise<void> {
		const { installationId } = provider;
		if (!installationId) return;
		await nullWhenMissing(() =>
			this.app(provider).rest.apps.deleteInstallation({
				installation_id: Number(installationId),
			})
		);
	}

	installationToken(
		provider: GitProvider,
		scope: InstallationScope = {}
	): Promise<GithubInstallationToken> {
		const { installationId } = provider;
		if (!installationId) throw GIT_PROVIDER_ERRORS.notConnected();
		const { privateKey } = this.cipher.githubApp(provider);
		const authenticate = createAppAuth({
			appId: provider.clientId,
			privateKey,
			request: this.octokit(provider.url).request,
		});
		return this.http.use(provider.url, async () => {
			try {
				const { token, expiresAt } = await authenticate({
					type: 'installation',
					installationId,
					...scope,
				});
				return { token, expiresAt: new Date(expiresAt) };
			} catch (error) {
				throw installationFailure(error);
			}
		});
	}

	async installationClient(provider: GitProvider): Promise<Octokit> {
		const { token } = await this.apiToken(provider);
		return this.octokit(provider.url, { auth: token });
	}

	webhookSecret(provider: GitProvider): string {
		return this.cipher.githubApp(provider).webhookSecret;
	}

	private async apiToken(
		provider: GitProvider
	): Promise<GithubInstallationToken> {
		const key = `${provider.id}:${provider.updatedAt.getTime()}`;
		const usableUntil = addSeconds(
			new Date(),
			GIT_TOKEN.REFRESH_MARGIN_SECONDS
		);
		for (const [issuedKey, { expiresAt }] of this.apiTokens) {
			if (expiresAt <= usableUntil) this.apiTokens.delete(issuedKey);
		}
		const cached = this.apiTokens.get(key);
		if (cached) return cached;
		const issued = await this.installationToken(provider);
		this.apiTokens.set(key, issued);
		return issued;
	}

	private app(provider: GitProvider): Octokit {
		return this.octokit(provider.url, {
			authStrategy: createAppAuth,
			auth: {
				appId: provider.clientId,
				privateKey: this.cipher.githubApp(provider).privateKey,
			},
		});
	}

	private octokit(
		serverUrl: string,
		authentication: Pick<
			NonNullable<ConstructorParameters<typeof Octokit>[0]>,
			'auth' | 'authStrategy'
		> = {}
	): Octokit {
		return new Octokit({
			...authentication,
			baseUrl: githubApiUrl(serverUrl),
			userAgent: GIT_REQUEST.USER_AGENT,
			request: { fetch: this.http.fetch },
			log: SILENT_LOG,
		});
	}
}

type InstallationData = Awaited<
	ReturnType<Octokit['rest']['apps']['getInstallation']>
>['data'];

function toInstallation({
	id,
	account,
	html_url: url,
}: InstallationData): GithubInstallation {
	return {
		id: String(id),
		account: account && 'login' in account ? account.login : null,
		url,
	};
}

function installationFailure(error: unknown): unknown {
	if (isRateLimited(error)) return error;
	const status = responseStatus(error);
	if (status === HttpStatus.UNPROCESSABLE_ENTITY) {
		return GIT_PROVIDER_ERRORS.repositoryNotFound();
	}
	return status !== null && UNUSABLE_INSTALLATION_STATUSES.has(status)
		? GIT_PROVIDER_ERRORS.notConnected()
		: error;
}
