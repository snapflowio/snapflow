/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { CreateRegistryDto } from '../dto/registry.dto';
import type { Registry } from '../entities/registry.entity';

export type CreateRegistryInput = Omit<CreateRegistryDto, 'registryType'> &
	Pick<Registry, 'registryType'>;

export type RegistryLogin = Pick<
	Registry,
	'registryUrl' | 'username' | 'password' | 'organizationId'
>;
