/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { CONTAINER_NAME_PATTERN } from '@snapflow/schemas/workload/constants/workload.constants';

export const WORKLOAD_POD_LIMITS = {
	maximumContainers: 32,
	maximumPorts: 256,
	maximumSearchDomains: 6,
	maximumContainerNameLength: 63,
	containerNamePattern: CONTAINER_NAME_PATTERN,
} as const;

export const UNLIMITED_ULIMIT = -1;
export const CONTAINER_ULIMIT_NAMES: ReadonlySet<string> = new Set([
	'as',
	'core',
	'cpu',
	'data',
	'fsize',
	'locks',
	'memlock',
	'msgqueue',
	'nice',
	'nofile',
	'nproc',
	'rss',
	'rtprio',
	'rttime',
	'sigpending',
	'stack',
]);

export const SANDBOX_CONTAINER_NAME = 'sandbox';

export const SANDBOX_CONTAINER_RESTART_MAX_RETRIES = 5;

export const SANDBOX_WORKLOAD_RESTART_MAX_RETRIES = 5;

export const DOCKER_SOCKET_PATH = '/var/run/docker.sock';

export const MINIMUM_DOCKER_DISK_GIB = 2;

export const SERVICE_DATA_VOLUME_PATH = '/run/snapflow/data';
