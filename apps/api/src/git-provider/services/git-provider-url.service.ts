/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { API_GLOBAL_PREFIX } from '../../common/constants/api-path.constants';
import { TypedConfigService } from '../../config/services/typed-config.service';
import {
	GIT_PROVIDER_ROUTE,
	GIT_PROVIDER_SETTINGS,
} from '../constants/git-provider.constants';

@Injectable()
export class GitProviderUrlService {
	private readonly apiUrl: string;
	private readonly dashboardUrl: string;

	constructor(config: TypedConfigService) {
		this.apiUrl = config.getOrThrow('authBaseUrl');
		this.dashboardUrl = config.getOrThrow('dashboardUrl');
	}

	get oauthCallback(): string {
		return this.callback(GIT_PROVIDER_ROUTE.OAUTH_CALLBACK);
	}

	get githubCreated(): string {
		return this.callback(GIT_PROVIDER_ROUTE.GITHUB_CREATED);
	}

	get githubInstalled(): string {
		return this.callback(GIT_PROVIDER_ROUTE.GITHUB_INSTALLED);
	}

	githubWebhook(providerId: string): string {
		return this.callback(
			GIT_PROVIDER_ROUTE.GITHUB_WEBHOOK.replace(':providerId', providerId)
		);
	}

	settings(search: Readonly<Record<string, string>>): string {
		const url = new URL(`${this.dashboardUrl}${GIT_PROVIDER_SETTINGS.PATH}`);
		url.search = new URLSearchParams(search).toString();
		return url.href;
	}

	private callback(path: string): string {
		return `${this.apiUrl}/${API_GLOBAL_PREFIX}/${GIT_PROVIDER_ROUTE.CONTROLLER}/${path}`;
	}
}
