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

import * as z from 'zod';
import {
	httpProtocolUrl,
	safeDisplayString,
} from '../../common/fields/string.field';
import {
	GIT_BRANCH_PATTERN,
	GIT_NAMESPACE_PATTERN,
	GIT_PROVIDER_LIMITS,
	GIT_PROVIDER_MESSAGES,
	GIT_REPOSITORY_PATTERN,
	GITHUB_ORGANIZATION_PATTERN,
} from '../constants/git-provider.constants';
import { parseGitRemote } from '../utils/git-remote.util';

const TRAILING_SLASHES = /\/+$/;

function isPlainUrl(value: string): boolean {
	const url = URL.parse(value);
	return !(url?.username || url?.password || url?.search || url?.hash);
}

function isOrigin(value: string): boolean {
	const url = URL.parse(value);
	return isPlainUrl(value) && url?.pathname === '/';
}

const serverUrl = httpProtocolUrl.max(GIT_PROVIDER_LIMITS.MAXIMUM_URL_LENGTH);

export const gitProviderNameField = safeDisplayString
	.min(1, GIT_PROVIDER_MESSAGES.NAME_REQUIRED)
	.max(GIT_PROVIDER_LIMITS.MAXIMUM_NAME_LENGTH);

export const gitProviderUrlField = serverUrl
	.refine(isPlainUrl, { error: GIT_PROVIDER_MESSAGES.URL })
	.overwrite((value) => value.replace(TRAILING_SLASHES, ''))
	.meta({
		description:
			'Web address of the server; it must be reachable from the internet and cannot be changed later',
		example: 'https://gitlab.example.com',
	});

export const githubUrlField = serverUrl
	.refine(isOrigin, { error: GIT_PROVIDER_MESSAGES.ORIGIN })
	.overwrite((value) => value.replace(TRAILING_SLASHES, ''))
	.meta({
		description: 'Address of GitHub or of a GitHub Enterprise server',
		example: 'https://github.example.com',
	});

export const githubOrganizationField = z
	.string()
	.trim()
	.regex(GITHUB_ORGANIZATION_PATTERN, GIT_PROVIDER_MESSAGES.ORGANIZATION)
	.meta({
		description:
			'GitHub organization that will own the app; omit it for a personal account',
		example: 'acme',
	});

export const gitClientIdField = z
	.string()
	.trim()
	.min(1, GIT_PROVIDER_MESSAGES.CLIENT_ID_REQUIRED)
	.max(GIT_PROVIDER_LIMITS.MAXIMUM_CREDENTIAL_LENGTH);

export const gitClientSecretField = z
	.string()
	.trim()
	.min(1, GIT_PROVIDER_MESSAGES.CLIENT_SECRET_REQUIRED)
	.max(GIT_PROVIDER_LIMITS.MAXIMUM_CREDENTIAL_LENGTH);

export const gitNamespaceField = z
	.string()
	.trim()
	.max(GIT_PROVIDER_LIMITS.MAXIMUM_NAMESPACE_LENGTH)
	.regex(GIT_NAMESPACE_PATTERN, GIT_PROVIDER_MESSAGES.NAMESPACE);

export const gitRepositoryField = z
	.string()
	.max(GIT_PROVIDER_LIMITS.MAXIMUM_REPOSITORY_LENGTH)
	.regex(GIT_REPOSITORY_PATTERN, GIT_PROVIDER_MESSAGES.REPOSITORY)
	.meta({
		description: 'Full name of the repository, including its groups',
		example: 'acme/storefront',
	});

export const gitBranchField = z
	.string()
	.max(GIT_PROVIDER_LIMITS.MAXIMUM_REFERENCE_LENGTH)
	.regex(GIT_BRANCH_PATTERN, GIT_PROVIDER_MESSAGES.BRANCH)
	.meta({ description: 'Branch name', example: 'main' });

export const gitRemoteField = z
	.string()
	.trim()
	.max(GIT_PROVIDER_LIMITS.MAXIMUM_URL_LENGTH)
	.refine((value) => parseGitRemote(value) !== null, {
		error: GIT_PROVIDER_MESSAGES.REMOTE,
	})
	.meta({
		description: 'HTTPS or SSH address of a git repository',
		example: 'git@github.com:acme/storefront.git',
	});
