/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { registryHost } from '@snapflow/schemas/registry/utils/registry-url.util';
import type { Registry } from '../entities/registry.entity';

const DEFAULT_IMAGE_PREFIX = 'snapflow';

export function imagePrefixOf(registry: Pick<Registry, 'imagePrefix'>): string {
	return registry.imagePrefix || DEFAULT_IMAGE_PREFIX;
}

export function registryRepositoryPrefix(
	registry: Pick<Registry, 'registryUrl' | 'imagePrefix'>
): string {
	return `${registryHost(registry.registryUrl)}/${imagePrefixOf(registry)}`;
}
