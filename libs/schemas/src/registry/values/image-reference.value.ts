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
	DOCKER_HUB_INDEX_HOST,
	DOCKER_HUB_URL,
} from '../constants/docker-hub.constants';
import {
	IMAGE_DIGEST_HEX_LENGTHS,
	IMAGE_NAME_MAXIMUM_LENGTH,
	OFFICIAL_REPOSITORY_PREFIX,
	QUALIFIED_IMAGE_REFERENCE_PATTERN,
} from '../constants/image-reference.constants';
import { splitImageHost } from '../utils/image-host.util';

const DOMAIN_SEPARATOR = '/';
const DIGEST_ALGORITHM_SEPARATOR = ':';
const LOWERCASE_HEX = /^[a-f0-9]+$/;

export class ImageReferenceError extends Error {}

export class ImageReference {
	private constructor(
		readonly domain: string,
		readonly path: string,
		readonly tag: string | undefined,
		readonly digest: string | undefined
	) {}

	static parse(value: string): ImageReference {
		const match = QUALIFIED_IMAGE_REFERENCE_PATTERN.exec(normalize(value));
		const { domain, path, tag, digest } = match?.groups ?? {};
		if (!domain || !path) {
			throw new ImageReferenceError(
				`Invalid image reference "${value}". Use [registry[:port]/]repository[:tag][@algorithm:digest] with a lowercase repository`
			);
		}
		const name = `${domain}${DOMAIN_SEPARATOR}${path}`;
		if (name.length > IMAGE_NAME_MAXIMUM_LENGTH) {
			throw new ImageReferenceError(
				`Image repository name must be at most ${IMAGE_NAME_MAXIMUM_LENGTH} characters`
			);
		}
		if (digest) assertSupportedDigest(digest);
		return new ImageReference(domain, path, tag, digest);
	}

	static tryParse(value: string): ImageReference | null {
		try {
			return ImageReference.parse(value);
		} catch (error) {
			if (error instanceof ImageReferenceError) return null;
			throw error;
		}
	}

	get name(): string {
		return `${this.domain}${DOMAIN_SEPARATOR}${this.path}`;
	}

	get isDockerHub(): boolean {
		return this.domain === DOCKER_HUB_URL;
	}

	get manifestReference(): string | undefined {
		return this.digest ?? this.tag;
	}

	toString(): string {
		const tag = this.tag === undefined ? '' : `:${this.tag}`;
		const digest = this.digest === undefined ? '' : `@${this.digest}`;
		return `${this.name}${tag}${digest}`;
	}
}

function normalize(value: string): string {
	const { host, path: remainder } = splitImageHost(value);
	const canonicalDomain =
		host === null || host === DOCKER_HUB_INDEX_HOST ? DOCKER_HUB_URL : host;
	const officialPrefix =
		canonicalDomain === DOCKER_HUB_URL && !remainder.includes(DOMAIN_SEPARATOR)
			? OFFICIAL_REPOSITORY_PREFIX
			: '';
	return `${canonicalDomain}${DOMAIN_SEPARATOR}${officialPrefix}${remainder}`;
}

function assertSupportedDigest(digest: string): void {
	const separator = digest.indexOf(DIGEST_ALGORITHM_SEPARATOR);
	const algorithm = digest.slice(0, separator);
	const encoded = digest.slice(separator + 1);
	const expectedLength = IMAGE_DIGEST_HEX_LENGTHS.get(algorithm);
	if (
		expectedLength === undefined ||
		encoded.length !== expectedLength ||
		!LOWERCASE_HEX.test(encoded)
	) {
		throw new ImageReferenceError(
			`Unsupported image digest "${digest}". Use sha256, sha384 or sha512 with lowercase hex`
		);
	}
}
