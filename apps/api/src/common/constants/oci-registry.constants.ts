/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const CONTENT_DIGEST_HEADER = 'docker-content-digest';
export const AUTHENTICATE_HEADER = 'www-authenticate';
export const CONTENT_LENGTH_HEADER = 'content-length';

export const MANIFEST_MEDIA_TYPES = [
	'application/vnd.oci.image.index.v1+json',
	'application/vnd.oci.image.manifest.v1+json',
	'application/vnd.docker.distribution.manifest.list.v2+json',
	'application/vnd.docker.distribution.manifest.v2+json',
] as const;

export const DOCKER_HUB_REGISTRY_HOST = 'registry-1.docker.io';

export const REGISTRY_AUTH = {
	BEARER_SCHEME: 'Bearer',
	BASIC_SCHEME: 'Basic',
	CREDENTIAL_ENCODING: 'base64',
	CHALLENGE_PARAMETER: /(\w+)="([^"]*)"/g,
	CHALLENGE_REALM: 'realm',
	ACCOUNT_PARAMETER: 'account',
	FORWARDED_CHALLENGE_PARAMETERS: ['service', 'scope'],
} as const;

export const REGISTRY_API_VERSION_PATH = '/v2/';
