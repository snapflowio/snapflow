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

import { DOCKER_HUB_URL } from '../constants/docker-hub.constants';
import { splitImageHost } from './image-host.util';
import { normalizeRegistryHost, registryHost } from './registry-url.util';

const PATH_SEPARATOR = '/';
const IMAGE_VERSION_PATTERN = /[:@].*$/;
const OTHER_NAMESPACE_RANK = -1;

export interface SavedRegistry {
	registryUrl: string;
	imagePrefix: string | null;
}

export interface RegistryLocation {
	host: string;
	path: string;
}

function registryLocation(host: string | null, path: string): RegistryLocation {
	return {
		host:
			host === null
				? DOCKER_HUB_URL
				: normalizeRegistryHost(host).toLowerCase(),
		path,
	};
}

export function imageLocation(image: string): RegistryLocation {
	const { host, path } = splitImageHost(image.trim());
	return registryLocation(host, path);
}

export function savedRegistryLocation(registryUrl: string): RegistryLocation {
	const saved = registryHost(registryUrl);
	const separator = saved.indexOf(PATH_SEPARATOR);
	return separator < 0
		? registryLocation(saved, '')
		: registryLocation(saved.slice(0, separator), saved.slice(separator + 1));
}

export function registryServesImage(
	registryUrl: string,
	image: string
): boolean {
	const saved = savedRegistryLocation(registryUrl);
	const target = imageLocation(image);
	return (
		saved.host === target.host &&
		(saved.path === '' ||
			target.path.startsWith(`${saved.path}${PATH_SEPARATOR}`))
	);
}

function namespaceRank(imagePrefix: string | null, path: string): number {
	const parts = (imagePrefix ?? '')
		.toLowerCase()
		.split(PATH_SEPARATOR)
		.filter((part) => part !== '');
	const repository = path
		.toLowerCase()
		.replace(IMAGE_VERSION_PATTERN, '')
		.split(PATH_SEPARATOR);
	return parts.every((part, index) => part === repository[index])
		? parts.length
		: OTHER_NAMESPACE_RANK;
}

export function registryForImage<Registry extends SavedRegistry>(
	newestFirst: readonly Registry[],
	image: string
): Registry | null {
	const { path } = imageLocation(image);
	const [best] = newestFirst
		.filter(({ registryUrl }) => registryServesImage(registryUrl, image))
		.map((registry) => ({
			registry,
			rank: namespaceRank(registry.imagePrefix, path),
		}))
		.sort((left, right) => right.rank - left.rank);
	return best?.registry ?? null;
}
