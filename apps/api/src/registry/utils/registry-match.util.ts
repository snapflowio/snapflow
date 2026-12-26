/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { DOCKER_HUB_URL } from '@snapflow/schemas/registry/constants/docker-hub.constants';
import {
	registryServesImage,
	savedRegistryLocation,
} from '@snapflow/schemas/registry/utils/registry-match.util';
import {
	registryEndpoint,
	registryOrigin,
} from '@snapflow/schemas/registry/utils/registry-url.util';
import { DOCKER_HUB_REGISTRY_HOST } from '../../common/constants/oci-registry.constants';
import { Registry } from '../entities/registry.entity';
import { RegistryType } from '../enums/registry-type.enum';

const CLOUD_REGISTRY_RANK = 0;
const SHARED_REGISTRY_RANK = 1;
const TEMPORARY_REGISTRY_ID_PREFIX = 'temp-';
const TEMPORARY_REGISTRY_NAME_PREFIX = 'Temporary';

function registryRank(registry: Registry): number {
	return registry.registryType === RegistryType.CLOUD
		? CLOUD_REGISTRY_RANK
		: SHARED_REGISTRY_RANK;
}

export function findRegistryByUrlMatch(
	registries: readonly Registry[],
	reference: string
): Registry | null {
	const ranked = [...registries].sort(
		(left, right) => registryRank(left) - registryRank(right)
	);
	return (
		ranked.find((registry) =>
			registryServesImage(registry.registryUrl, reference)
		) ?? null
	);
}

export function registryApiEndpoint(registryUrl: string): string {
	if (savedRegistryLocation(registryUrl).host === DOCKER_HUB_URL) {
		return registryEndpoint(DOCKER_HUB_REGISTRY_HOST);
	}
	return registryOrigin(registryUrl) ?? registryEndpoint(registryUrl);
}

export function temporaryRegistryConfig(registryOrigin: string): Registry {
	const registry = new Registry();
	registry.id = `${TEMPORARY_REGISTRY_ID_PREFIX}${registryOrigin}`;
	registry.registryName = `${TEMPORARY_REGISTRY_NAME_PREFIX} ${registryOrigin}`;
	registry.registryUrl = registryEndpoint(registryOrigin);
	registry.username = '';
	registry.password = '';
	registry.registryType = RegistryType.INTERNAL;
	return registry;
}
