/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import {
	DOCKER_HUB_HOSTS,
	DOCKER_HUB_URL,
} from '../constants/docker-hub.constants';

const URL_SCHEME_PATTERN = /^https?:\/\//;
const PLAINTEXT_REGISTRY_HOSTS: ReadonlySet<string> = new Set([
	'localhost',
	'127.0.0.1',
]);
const PLAINTEXT_SCHEME = 'http';
const TLS_SCHEME = 'https';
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
	const secure = `${TLS_SCHEME}://${trimmed}`;
	const host = URL.parse(secure)?.hostname;
	return host && PLAINTEXT_REGISTRY_HOSTS.has(host)
		? `${PLAINTEXT_SCHEME}://${trimmed}`
		: secure;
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

export function normalizeRegistryHost(host: string): string {
	const trimmed = host.trim();
	return trimmed === '' || DOCKER_HUB_HOSTS.has(trimmed.toLowerCase())
		? DOCKER_HUB_URL
		: trimmed;
}
