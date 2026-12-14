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

import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import * as z from 'zod';
import {
	DOCKER_CONFIG_DIRECTORY,
	DOCKER_CONFIG_FILE,
	DOCKER_CONFIG_VARIABLE,
	HTTP_STATUS,
	IMAGE_DIGEST_PATTERN,
	REGISTRY_BEARER_SCHEME,
	REGISTRY_CHALLENGE_HEADER,
	REGISTRY_DIGEST_HEADER,
	REGISTRY_MANIFEST_ACCEPT,
	REGISTRY_REQUEST_TIMEOUT_MILLISECONDS,
} from './images.constants';

const CHALLENGE_PARAMETER_PATTERN = /(\w+)="([^"]*)"/g;
const REPOSITORY_HOST_SEPARATOR = '/';

const dockerConfigSchema = z.object({
	auths: z.record(z.string(), z.object({ auth: z.string().optional() })),
});

const registryTokenSchema = z.union([
	z.object({ token: z.string().min(1) }),
	z.object({ access_token: z.string().min(1) }),
]);

export interface ImageRepository {
	readonly host: string;
	readonly path: string;
}

export function parseImageRepository(repository: string): ImageRepository {
	const separator = repository.indexOf(REPOSITORY_HOST_SEPARATOR);
	if (separator <= 0) {
		throw new Error(
			`Image repository "${repository}" must start with a registry host, for example ghcr.io/snapflowio/snapflow/templates`
		);
	}
	return {
		host: repository.slice(0, separator),
		path: repository.slice(separator + 1),
	};
}

async function readRegistryBasicAuth(
	host: string
): Promise<string | undefined> {
	const directory =
		process.env[DOCKER_CONFIG_VARIABLE] ??
		join(homedir(), DOCKER_CONFIG_DIRECTORY);
	const file = join(directory, DOCKER_CONFIG_FILE);
	if (!existsSync(file)) return undefined;
	const config = dockerConfigSchema.safeParse(
		JSON.parse(await readFile(file, 'utf8'))
	);
	return config.success ? config.data.auths[host]?.auth : undefined;
}

async function fetchBearerToken(
	challenge: string,
	host: string
): Promise<string> {
	if (!challenge.startsWith(REGISTRY_BEARER_SCHEME)) {
		throw new Error(`${host} asked for unsupported authentication`);
	}
	const parameters = new Map(
		[...challenge.matchAll(CHALLENGE_PARAMETER_PATTERN)].map(
			([, key = '', value = '']) => [key, value]
		)
	);
	const realm = parameters.get('realm');
	if (!realm) throw new Error(`${host} sent a token challenge without a realm`);
	const url = new URL(realm);
	for (const key of ['service', 'scope']) {
		const value = parameters.get(key);
		if (value) url.searchParams.set(key, value);
	}
	const basicAuth = await readRegistryBasicAuth(host);
	const response = await fetch(url, {
		headers: basicAuth ? { Authorization: `Basic ${basicAuth}` } : {},
		signal: AbortSignal.timeout(REGISTRY_REQUEST_TIMEOUT_MILLISECONDS),
	});
	if (!response.ok) {
		throw new Error(
			`${host} refused a registry token with HTTP ${response.status}`
		);
	}
	const token = registryTokenSchema.parse(await response.json());
	return 'token' in token ? token.token : token.access_token;
}

function headManifest(url: string, token?: string): Promise<Response> {
	return fetch(url, {
		method: 'HEAD',
		headers: {
			Accept: REGISTRY_MANIFEST_ACCEPT,
			...(token ? { Authorization: `${REGISTRY_BEARER_SCHEME} ${token}` } : {}),
		},
		signal: AbortSignal.timeout(REGISTRY_REQUEST_TIMEOUT_MILLISECONDS),
	});
}

export async function findPublishedDigest(
	repository: string,
	tag: string
): Promise<string | undefined> {
	const { host, path } = parseImageRepository(repository);
	const url = `https://${host}/v2/${path}/manifests/${tag}`;
	let response = await headManifest(url);
	if (response.status === HTTP_STATUS.UNAUTHORIZED) {
		const challenge = response.headers.get(REGISTRY_CHALLENGE_HEADER) ?? '';
		response = await headManifest(url, await fetchBearerToken(challenge, host));
	}
	if (response.status === HTTP_STATUS.NOT_FOUND) return undefined;
	if (response.status !== HTTP_STATUS.OK) {
		throw new Error(
			`Checking ${repository}:${tag} failed with HTTP ${response.status}`
		);
	}
	const digest = response.headers.get(REGISTRY_DIGEST_HEADER) ?? '';
	if (!IMAGE_DIGEST_PATTERN.test(digest)) {
		throw new Error(`${repository}:${tag} has no valid manifest digest`);
	}
	return digest;
}
