/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { DOCKER_HUB_REFERENCE } from '../../common/constants/image-reference.constants';

export const MAXIMUM_ORGANIZATION_REGISTRIES = 100;

export const DOCKER_HUB_URL = DOCKER_HUB_REFERENCE.domain;

export const DOCKER_HUB_HOSTS: ReadonlySet<string> = new Set([
	DOCKER_HUB_URL,
	DOCKER_HUB_REFERENCE.indexDomain,
	'registry-1.docker.io',
	'registry.hub.docker.com',
]);

export const PLATFORM_REGISTRY_ENCRYPTION_SCOPE =
	'00000000-0000-0000-0000-000000000000';
