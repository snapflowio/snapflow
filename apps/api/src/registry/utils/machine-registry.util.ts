/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { registryEndpoint } from '@snapflow/schemas/registry/utils/registry-url.util';
import type { Registry as JobRegistry } from '../../machine/dto/contract/registry.dto';
import type { Registry } from '../entities/registry.entity';

export type RegistryCredentials = Pick<
	Registry,
	'registryUrl' | 'username' | 'password' | 'imagePrefix'
>;

export function machineRegistry(credentials: RegistryCredentials): JobRegistry {
	return {
		url: registryEndpoint(credentials.registryUrl),
		username: credentials.username || undefined,
		password: credentials.password || undefined,
		project: credentials.imagePrefix || undefined,
	};
}
