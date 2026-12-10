/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { registryEndpoint } from '@snapflow/schemas/docker-registry/utils/registry-url.util';
import type { Registry } from '../../machine/dto/contract/registry.dto';
import type { DockerRegistry } from '../entities/docker-registry.entity';

export type RegistryCredentials = Pick<
	DockerRegistry,
	'url' | 'username' | 'password' | 'project'
>;

export function machineRegistry(credentials: RegistryCredentials): Registry {
	return {
		url: registryEndpoint(credentials.url),
		username: credentials.username || undefined,
		password: credentials.password || undefined,
		project: credentials.project || undefined,
	};
}
