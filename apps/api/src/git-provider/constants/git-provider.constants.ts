/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { BYTES_PER_MIB } from '@snapflow/schemas/common/constants/byte.constants';
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';

export const GIT_READ_RETRY = {
	maximumRetries: 2,
	minimumWaitMilliseconds: MILLISECONDS_PER_SECOND / 2,
	maximumWaitMilliseconds: 4 * MILLISECONDS_PER_SECOND,
} as const;

export const GIT_REQUEST = {
	TIMEOUT_MILLISECONDS: 15 * MILLISECONDS_PER_SECOND,
	MAXIMUM_RESPONSE_BYTES: 8 * BYTES_PER_MIB,
	USER_AGENT: 'snapflow',
} as const;

export const GIT_CONTENTS = {
	GITHUB_MAXIMUM_ENTRIES: 1_000,
} as const;

export const GIT_REFERENCES = {
	MAXIMUM_BYTES: 32 * BYTES_PER_MIB,
	SERVICE: 'git-upload-pack',
	CONTENT_TYPE: 'application/x-git-upload-pack-advertisement',
	BRANCH_PREFIX: 'refs/heads/',
	TAG_PREFIX: 'refs/tags/',
	REFERENCE_PREFIX: 'refs/',
	PEELED_SUFFIX: '^{}',
} as const;

export const GIT_PAGE = {
	FIRST: 1,
	SIZE: 100,
	GITEA_SIZE: 50,
	MINIMUM_ITEMS: 30,
	MAXIMUM_REQUESTS: 10,
} as const;

export const GIT_PROVIDER_STATE = {
	KEY_PREFIX: 'git-provider-state',
	TTL_SECONDS: 600,
	BYTES: 32,
} as const;

export const GIT_TOKEN = {
	LOCK_PREFIX: 'git-provider-token',
	LOCK_TTL_SECONDS: 30,
	LOCK_WAIT_MILLISECONDS: 20 * MILLISECONDS_PER_SECOND,
	REFRESH_MARGIN_SECONDS: 600,
	DEFAULT_LIFETIME_SECONDS: 3_600,
} as const;

export const GIT_PROVIDER_ROUTE = {
	CONTROLLER: 'git-providers',
	OAUTH_CALLBACK: 'callback',
	GITHUB_CREATED: 'github/created',
	GITHUB_INSTALLED: 'github/installed',
	GITHUB_WEBHOOK: 'github/:providerId/webhook',
} as const;

export const GIT_PROVIDER_SETTINGS = {
	PATH: '/settings/git-providers',
	CONNECTED_PARAM: 'connected',
	PENDING_PARAM: 'pending',
	ERROR_PARAM: 'error',
} as const;
