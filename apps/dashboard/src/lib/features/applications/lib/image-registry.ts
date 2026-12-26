/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { ContainerRegistry } from '@snapflow/api-client';
import { DOCKER_HUB_URL } from '@snapflow/schemas/registry/constants/docker-hub.constants';
import {
	imageLocation,
	registryForImage,
	registryServesImage,
} from '@snapflow/schemas/registry/utils/registry-match.util';
import {
	normalizeRegistryHost,
	registryHost,
} from '@snapflow/schemas/registry/utils/registry-url.util';

const PATH_SEPARATOR = '/';

export const RegistryAccess = { Public: 'public', Custom: 'custom' } as const;

export function savedRegistryHost({
	registryUrl,
}: Pick<ContainerRegistry, 'registryUrl'>): string {
	return normalizeRegistryHost(registryHost(registryUrl));
}

export function savedRegistryAddress(
	registry: Pick<ContainerRegistry, 'registryUrl' | 'imagePrefix'>
): string {
	return [savedRegistryHost(registry), registry.imagePrefix]
		.filter(Boolean)
		.join(PATH_SEPARATOR);
}

export function usableRegistries(
	registries: readonly ContainerRegistry[]
): ContainerRegistry[] {
	const addresses = new Set<string>();
	return registries.filter((registry) => {
		const address = savedRegistryAddress(registry);
		if (addresses.has(address)) return false;
		addresses.add(address);
		return true;
	});
}

export function imageOnRegistry(
	image: string,
	registry: ContainerRegistry
): string {
	if (registryServesImage(registry.registryUrl, image)) return image;
	const host = savedRegistryHost(registry);
	const { path } = imageLocation(image);
	const prefix = path === '' ? registry.imagePrefix : null;
	return [host === DOCKER_HUB_URL ? null : host, prefix, path]
		.filter((part) => part !== null)
		.join(PATH_SEPARATOR);
}

export function registryAccess(
	image: string | null,
	registryUsername: string | null,
	registries: readonly ContainerRegistry[]
): string {
	if (registryUsername) return RegistryAccess.Custom;
	return registryForImage(registries, image ?? '')?.id ?? RegistryAccess.Public;
}
