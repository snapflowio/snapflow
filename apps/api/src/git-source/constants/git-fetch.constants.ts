/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	BYTES_PER_GIB,
	BYTES_PER_MIB,
} from '@snapflow/schemas/common/constants/byte.constants';
import {
	MILLISECONDS_PER_MINUTE,
	MILLISECONDS_PER_SECOND,
	SECONDS_PER_DAY,
	SECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';
import { BUILD_CONTEXT_REUPLOAD_AGE_DAYS } from '../../object-storage/constants/build-context.constants';
import { GitWorkspaceLane } from '../enums/git-workspace-lane.enum';

export const GIT_PROCESS = {
	GIT: 'git',
	SSH: 'ssh',
	SSH_ADD: 'ssh-add',
	SSH_AGENT: 'ssh-agent',
	TAR: 'tar',
	PATH: '/usr/local/bin:/usr/bin:/bin',
	LOCALE: 'C.UTF-8',
	KILL_SIGNAL: 'SIGKILL',
	STREAMED_FILE_BYTES: 16 * BYTES_PER_MIB,
	MAXIMUM_OUTPUT_BYTES: 64 * BYTES_PER_MIB,
	MAXIMUM_DIAGNOSTIC_BYTES: 2_048,
} as const;

export const GIT_WORKSPACE = {
	ROOT_DIRECTORY: 'snapflow-git',
	DIRECTORY_PREFIX: 'fetch-',
	TREE: 'source',
	ARCHIVE: 'source.tar.gz',
	AGENT_SOCKET: 'agent',
	KNOWN_HOSTS: 'known_hosts',
	SSH_CONFIG: 'ssh_config',
	GIT_CONFIG: 'git_config',
	LARGE_FILE: 'large-file',
	PRIVATE_FILE_MODE: 0o600,
	SIZE_CHECK_MILLISECONDS: 2 * MILLISECONDS_PER_SECOND,
} as const;

const BROWSE_TIMEOUT_MILLISECONDS = 90 * MILLISECONDS_PER_SECOND;

export const GIT_WORKSPACE_LANES = {
	[GitWorkspaceLane.ARCHIVE]: {
		CONCURRENT_FETCHES: 4,
		CONCURRENT_FETCHES_PER_ORGANIZATION: 2,
		MAXIMUM_BYTES: 4 * BYTES_PER_GIB,
		TIMEOUT_MILLISECONDS: 30 * MILLISECONDS_PER_MINUTE,
	},
	[GitWorkspaceLane.BROWSE]: {
		CONCURRENT_FETCHES: 4,
		CONCURRENT_FETCHES_PER_ORGANIZATION: 2,
		MAXIMUM_BYTES: BYTES_PER_GIB,
		TIMEOUT_MILLISECONDS: BROWSE_TIMEOUT_MILLISECONDS,
	},
} as const satisfies Record<GitWorkspaceLane, object>;

export const GIT_TRANSPORT = {
	SECURE_PROTOCOLS: 'ssh:https',
	EVERY_PROTOCOL: 'ssh:https:http',
	LOOPBACK: '127.0.0.1',
	HTTPS_PORT: 443,
	REFUSED_SSH_HOST: 'only-the-host-of-the-repository-is-allowed.invalid.',
	CONNECT_TIMEOUT_SECONDS: 15,
	ALIVE_INTERVAL_SECONDS: 15,
	MAXIMUM_MISSED_REPLIES: 4,
	STALLED_BYTES_PER_SECOND: 1_000,
	STALLED_SECONDS: SECONDS_PER_MINUTE,
} as const;

export const SOURCE_ARCHIVE = {
	MAXIMUM_BYTES: BYTES_PER_GIB,
	DIGEST_ALGORITHM: 'sha256',
	KEY_PREFIX: 'git-source-archive',
	TTL_SECONDS: BUILD_CONTEXT_REUPLOAD_AGE_DAYS * SECONDS_PER_DAY,
	LOCK_PREFIX: 'git-source-archive-lock',
	LOCK_TTL_SECONDS: 30,
} as const;

export const GIT_LFS = {
	OBJECT_MEDIA_TYPE: 'application/vnd.git-lfs+json',
	AUTHENTICATE_COMMAND: 'git-lfs-authenticate',
	OPERATION: 'download',
	TRANSFER: 'basic',
	DIGEST_ALGORITHM: 'sha256',
	CONFIGURATION_FILE: '.lfsconfig',
	HTTP_ENDPOINT_SUFFIX: '/info/lfs',
	BATCH_PATH: '/objects/batch',
	MAXIMUM_POINTER_BYTES: 1_024,
	BATCH_SIZE: 100,
	CONCURRENT_DOWNLOADS: 4,
	MAXIMUM_REDIRECTS: 5,
	STALLED_MILLISECONDS: MILLISECONDS_PER_MINUTE,
} as const;

export const REPOSITORY_BROWSE = {
	QUEUE_KEY: 'repository-browse-requests',
	CLAIM_PREFIX: 'repository-browse-claim',
	CLAIM_TTL_SECONDS: 10,
	OUTCOME_PREFIX: 'repository-browse-outcome',
	OUTCOME_TTL_SECONDS: 2 * SECONDS_PER_MINUTE,
	OUTCOME_POLL_MILLISECONDS: 500,
	REQUEST_TIMEOUT_MILLISECONDS: BROWSE_TIMEOUT_MILLISECONDS,
	LOCK_PREFIX: 'repository-browse-lock',
	LOCK_TTL_SECONDS: 30,
	RESULT_PREFIX: 'repository-browse',
	RESULT_TTL_SECONDS: 10 * SECONDS_PER_MINUTE,
	MAXIMUM_ENTRIES: 10_000,
	POLL_EXPRESSION: '*/1 * * * * *',
	JOB_NAME: 'git-source-browse',
} as const;
