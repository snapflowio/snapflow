/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { GitProviderType } from '@snapflow/api-client';
import Bitbucket from '#lib/components/icons/bitbucket.svelte';
import Gitea from '#lib/components/icons/gitea.svelte';
import Github from '#lib/components/icons/github.svelte';
import Gitlab from '#lib/components/icons/gitlab.svelte';
import type { IconComponent } from '#lib/components/icons/icon-component.ts';

export type OauthProviderType = Exclude<
	GitProviderType,
	typeof GitProviderType.Github
>;

interface OauthProviderSpec {
	setup: string;
	clientIdLabel: string;
	clientSecretLabel: string;
	namespacesLabel: string;
	namespacesPlaceholder: string;
	namespacesHint: string;
}

export const GIT_PROVIDER_LABEL: Readonly<Record<GitProviderType, string>> = {
	[GitProviderType.Github]: 'GitHub',
	[GitProviderType.Gitlab]: 'GitLab',
	[GitProviderType.Gitea]: 'Gitea',
	[GitProviderType.Bitbucket]: 'Bitbucket',
};

export const GIT_PROVIDER_ICON: Readonly<
	Record<GitProviderType, IconComponent>
> = {
	[GitProviderType.Github]: Github,
	[GitProviderType.Gitlab]: Gitlab,
	[GitProviderType.Gitea]: Gitea,
	[GitProviderType.Bitbucket]: Bitbucket,
};

export const GIT_PROVIDER_TYPE_OPTIONS = Object.values(GitProviderType).map(
	(type) => ({
		value: type,
		title: GIT_PROVIDER_LABEL[type],
		icon: GIT_PROVIDER_ICON[type],
	})
);

export const OAUTH_PROVIDER_SPECS: Readonly<
	Record<OauthProviderType, OauthProviderSpec>
> = {
	[GitProviderType.Gitlab]: {
		setup:
			'In GitLab, open Preferences > Applications and add a confidential application with these values.',
		clientIdLabel: 'Application ID',
		clientSecretLabel: 'Secret',
		namespacesLabel: 'Groups (optional)',
		namespacesPlaceholder: 'acme, acme/platform',
		namespacesHint:
			'Separate groups with commas. Leave it empty for every repository the account can read.',
	},
	[GitProviderType.Gitea]: {
		setup:
			'In Gitea, open Settings > Applications and create a confidential OAuth2 application with this redirect URL. Snapflow asks for the scopes when you connect.',
		clientIdLabel: 'Client ID',
		clientSecretLabel: 'Client secret',
		namespacesLabel: 'Organizations (optional)',
		namespacesPlaceholder: 'acme, platform',
		namespacesHint:
			'Separate organizations with commas. Leave it empty for every repository the account can read.',
	},
	[GitProviderType.Bitbucket]: {
		setup:
			'In Bitbucket, open Workspace settings > OAuth consumers and add a consumer with these values. Give it the Account: Read, Repositories: Read and Pull requests: Read permissions.',
		clientIdLabel: 'Key',
		clientSecretLabel: 'Secret',
		namespacesLabel: 'Workspace',
		namespacesPlaceholder: 'acme',
		namespacesHint: 'The workspace ID from its Bitbucket URL.',
	},
};

export function isOauthProvider(
	type: GitProviderType
): type is OauthProviderType {
	return type !== GitProviderType.Github;
}
