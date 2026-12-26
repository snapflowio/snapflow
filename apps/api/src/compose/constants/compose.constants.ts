/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ComposeSourceType } from '@snapflow/schemas/compose/enums/compose-source-type.enum';
import { GitProviderType } from '@snapflow/schemas/git-provider/enums/git-provider-type.enum';

export const COMPOSE_PROVIDER_SOURCE_TYPES = {
	[GitProviderType.GITHUB]: ComposeSourceType.GITHUB,
	[GitProviderType.GITLAB]: ComposeSourceType.GITLAB,
	[GitProviderType.GITEA]: ComposeSourceType.GITEA,
	[GitProviderType.BITBUCKET]: ComposeSourceType.BITBUCKET,
} as const satisfies Record<GitProviderType, ComposeSourceType>;

export const COMPOSE_VARIABLE = {
	APP_NAME: 'APP_NAME',
	PROJECT_NAME: 'COMPOSE_PROJECT_NAME',
} as const;

export const COMPOSE_PREPARATION = {
	TIMEOUT_SECONDS: 900,
	SETTLEMENT_SECONDS: 930,
	MAXIMUM_FILE_BYTES: 1_024 * 1_024 * 1_024,
	ABANDONED_REASON: 'The deployment stopped waiting for the Compose file',
} as const;

export const COMPOSE_STEP = {
	PREPARE: 'Reading the Compose file',
	BUILD: (container: string) => `Building ${container}`,
} as const;

export const COMPOSE_LOG = {
	reattached:
		'The Compose file was read before the interruption, so it is not read again',
	portsNotOpened: (reason: string) =>
		`The new version is running, but its public ports could not be changed: ${reason}`,
	deletingVolumes: 'Stopping the project and deleting its volumes',
	volumesDeleted:
		'The volumes were deleted; the project starts with empty ones',
} as const;

export const COMPOSE_STORAGE = {
	NAMED: 'volumes',
	ANONYMOUS: 'anonymous',
	BINDS: 'binds',
	FILES: 'files',
	FILES_ROOT: '/files',
	PATH_DIGEST_LENGTH: 16,
	CONFIG_DIRECTORY: '/',
	SECRET_DIRECTORY: '/run/secrets',
	HOST_FOLDERS: 'host',
	DOCKER_SOCKETS: ['/var/run/docker.sock', '/run/docker.sock'],
	TIME_ZONE_FILES: ['/etc/localtime', '/etc/timezone'],
} as const;

export const HOST_SYSTEM_PATHS = [
	'/',
	'/bin',
	'/boot',
	'/dev',
	'/etc',
	'/lib',
	'/lib64',
	'/proc',
	'/run',
	'/sbin',
	'/sys',
	'/usr',
	'/var/lib/containerd',
	'/var/lib/docker',
	'/var/log',
	'/var/run',
] as const;

export const COMPOSE_GIT_CONTEXT = {
	FRAGMENT_SEPARATOR: '#',
	DIRECTORY_SEPARATOR: ':',
	DEFAULT_REFERENCE: 'HEAD',
	ROOT_DIRECTORY: '.',
	REPOSITORY_SUFFIX: '.git',
	GITHUB_SHORTHAND: 'github.com/',
	HTTPS_PREFIX: 'https://',
	SCP_PREFIX: 'git@',
	SSH_PREFIX: 'ssh://',
} as const;

export const COMPOSE_ULIMIT_DEFAULT = 0;

export const COMPOSE_GUEST_PORTS = {
	FIRST: 20_000,
	COUNT: 20_000,
} as const;

export const REDACTED_VALUE = '********';
