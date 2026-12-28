/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { GitProviderType } from '../enums/git-provider-type.enum';

export const GIT_PROVIDER_LIMITS = {
	MAXIMUM_PER_ORGANIZATION: 100,
	MAXIMUM_NAME_LENGTH: 255,
	MAXIMUM_URL_LENGTH: 2_048,
	MAXIMUM_CREDENTIAL_LENGTH: 1_024,
	MAXIMUM_NAMESPACE_LENGTH: 255,
	MAXIMUM_NAMESPACES: 50,
	MAXIMUM_REPOSITORY_LENGTH: 1_024,
	MAXIMUM_REFERENCE_LENGTH: 255,
} as const;

export const DEFAULT_GIT_PROVIDER_URL = {
	[GitProviderType.GITHUB]: 'https://github.com',
	[GitProviderType.GITLAB]: 'https://gitlab.com',
	[GitProviderType.GITEA]: 'https://gitea.com',
	[GitProviderType.BITBUCKET]: 'https://bitbucket.org',
} as const satisfies Record<GitProviderType, string>;

export const GITHUB_ORGANIZATION_PATTERN =
	/^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;

export const GIT_NAMESPACE_PATTERN =
	/^(?!.*(?:^|\/)\.{1,2}(?:\/|$))[\w.-]+(?:\/[\w.-]+)*$/;

export const GIT_REPOSITORY_PATTERN =
	/^(?!.*(?:^|\/)\.{1,2}(?:\/|$))[\w.-]+(?:\/[\w.-]+)+$/;

export const GIT_COMMIT_PATTERN = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;

export const GIT_BRANCH_PATTERN =
	/^(?![-/.])(?!.*(?:\.\.|\/\/|\/\.|@\{|\.lock(?:\/|$)))[^\s~^:?*[\\\p{Cc}]+(?<![/.])$/u;

export const GIT_PROVIDER_MESSAGES = {
	NAME_REQUIRED: 'Name is required',
	URL: 'Enter the web address of the server, without credentials, a query or a fragment',
	ORIGIN:
		'Enter only the address of the server, such as https://github.example.com',
	ORGANIZATION:
		'Enter the name of the organization as it appears in its GitHub URL',
	CLIENT_ID_REQUIRED: 'Client ID is required',
	CLIENT_SECRET_REQUIRED: 'Client secret is required',
	CREDENTIALS_TOGETHER: 'Enter the client ID and the client secret together',
	NAMESPACE:
		'Enter a group, organization or workspace path, such as acme/platform',
	REPOSITORY: 'Enter the repository as owner/name',
	BRANCH: 'Enter a valid branch name',
	REMOTE:
		'Enter an HTTPS URL without credentials, or an SSH URL such as git@github.com:acme/app.git',
} as const;
