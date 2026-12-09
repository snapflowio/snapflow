/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	DOCKER_HUB_HOSTS,
	DOCKER_HUB_URL,
} from '../constants/docker-registry-persistence.constants';
import type { DockerRegistry } from '../entities/docker-registry.entity';

const DEFAULT_REGISTRY_PROJECT = 'snapflow';
const URL_SCHEME_PATTERN = /^https?:\/\//;
const PLAINTEXT_REGISTRY_HOST_PREFIXES = ['localhost', '127.0.0.1'] as const;
const SLASH = '/';

function trimTrailingSlashes(value: string): string {
	let end = value.length;
	while (end > 0 && value[end - 1] === SLASH) end--;
	return value.slice(0, end);
}

export function registryEndpoint(url: string): string {
	const trimmed = trimTrailingSlashes(url.trim());
	if (URL_SCHEME_PATTERN.test(trimmed)) {
		return trimmed;
	}
	const scheme = PLAINTEXT_REGISTRY_HOST_PREFIXES.some((prefix) =>
		trimmed.startsWith(prefix)
	)
		? 'http'
		: 'https';
	return `${scheme}://${trimmed}`;
}

export function registryOrigin(url: string): string | null {
	return URL.parse(registryEndpoint(url))?.origin ?? null;
}

export function registryHost(url: string): string {
	return trimTrailingSlashes(url.trim().replace(URL_SCHEME_PATTERN, ''));
}

export function normalizeRegistryUrl(url: string): string {
	if (url.trim() === '') {
		return DOCKER_HUB_URL;
	}
	const endpoint = registryEndpoint(url);
	const host = URL.parse(endpoint)?.hostname;
	return host && DOCKER_HUB_HOSTS.has(host) ? DOCKER_HUB_URL : endpoint;
}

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
