/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { GitProviderType } from '@snapflow/schemas/git-provider/enums/git-provider-type.enum';
import type { GitOauthProviderType } from '../types/git-provider.types';

interface OauthProviderSettings {
	authorizePath: string;
	tokenPath: string;
	revokePath: string | null;
	scopes: readonly string[];
	requestsScopes: boolean;
	usesBasicAuthentication: boolean;
	tokenUsername: string;
}

export const OAUTH_PROVIDER: Readonly<
	Record<GitOauthProviderType, OauthProviderSettings>
> = {
	[GitProviderType.GITLAB]: {
		authorizePath: '/oauth/authorize',
		tokenPath: '/oauth/token',
		revokePath: '/oauth/revoke',
		scopes: ['api', 'read_repository'],
		requestsScopes: true,
		usesBasicAuthentication: false,
		tokenUsername: 'oauth2',
	},
	[GitProviderType.GITEA]: {
		authorizePath: '/login/oauth/authorize',
		tokenPath: '/login/oauth/access_token',
		revokePath: null,
		scopes: [
			'read:repository',
			'write:issue',
			'read:user',
			'read:organization',
		],
		requestsScopes: true,
		usesBasicAuthentication: false,
		tokenUsername: 'oauth2',
	},
	[GitProviderType.BITBUCKET]: {
		authorizePath: '/site/oauth2/authorize',
		tokenPath: '/site/oauth2/access_token',
		revokePath: null,
		scopes: ['repository', 'pullrequest'],
		requestsScopes: false,
		usesBasicAuthentication: true,
		tokenUsername: 'x-token-auth',
	},
};

export const REVOKED_GRANT_ERRORS: ReadonlySet<string> = new Set([
	'invalid_grant',
	'unauthorized_client',
]);

export const ACCESS_DENIED_ERROR = 'access_denied';

export const PKCE_CHALLENGE_METHOD = 'S256';
