/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { registryHost } from '@snapflow/schemas/docker-registry/utils/registry-url.util';
import type { DockerRegistry } from '../entities/docker-registry.entity';

const DEFAULT_REGISTRY_PROJECT = 'snapflow';

export function registryProject(
	registry: Pick<DockerRegistry, 'project'>
): string {
	return registry.project || DEFAULT_REGISTRY_PROJECT;
}

export function registryRepositoryPrefix(
	registry: Pick<DockerRegistry, 'url' | 'project'>
): string {
	return `${registryHost(registry.url)}/${registryProject(registry)}`;
}
