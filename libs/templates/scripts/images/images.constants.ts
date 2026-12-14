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

export const IMAGE_COMMAND = {
	IMAGE: 'image',
	PUBLISH: 'publish',
	DEV_PUBLISH: 'dev-publish',
} as const;

export type ImageCommand = (typeof IMAGE_COMMAND)[keyof typeof IMAGE_COMMAND];

export const IMAGE_OUTCOME = {
	BUILT: 'built',
	PUSHED: 'pushed',
	ALREADY_PUBLISHED: 'already-published',
} as const;

export type ImageOutcome = (typeof IMAGE_OUTCOME)[keyof typeof IMAGE_OUTCOME];

export const IMAGE_REPOSITORY_VARIABLE = 'TEMPLATE_IMAGE_REPOSITORY';

export const IMAGE_PLATFORM = 'linux/amd64';

export const IMAGE_OUTPUT_DIRECTORY = 'dist/templates';

export const IMAGE_LAYOUT_EXTENSION = '.oci';

export const IMAGE_METADATA_EXTENSION = '.json';

export const BUILDKIT_METADATA_DIGEST_KEY = 'containerimage.digest';

export const LAUNCHER_BUILD_CONTEXT = {
	name: 'launcher',
	directory: 'launcher',
} as const;

export const ISOLATED_DOCKER_CONFIG_PREFIX = 'template-docker-config-';

export const TRIVY_SCAN = {
	severities: 'CRITICAL,HIGH',
	ignoreFile: '.trivyignore.yaml',
} as const;

export const WORKSPACE_ROOT_FROM_PACKAGE = '../..';

export const DOCKER_CONFIG_VARIABLE = 'DOCKER_CONFIG';

export const DOCKER_CONFIG_DIRECTORY = '.docker';

export const DOCKER_CONFIG_FILE = 'config.json';

export const REGISTRY_MANIFEST_ACCEPT = [
	'application/vnd.oci.image.index.v1+json',
	'application/vnd.oci.image.manifest.v1+json',
	'application/vnd.docker.distribution.manifest.list.v2+json',
	'application/vnd.docker.distribution.manifest.v2+json',
].join(', ');

export const REGISTRY_DIGEST_HEADER = 'docker-content-digest';

export const REGISTRY_CHALLENGE_HEADER = 'www-authenticate';

export const REGISTRY_BEARER_SCHEME = 'Bearer';

export const REGISTRY_REQUEST_TIMEOUT_MILLISECONDS = 30_000;

export const HTTP_STATUS = {
	OK: 200,
	UNAUTHORIZED: 401,
	NOT_FOUND: 404,
} as const;

export const IMAGE_DIGEST_PATTERN = /^sha256:[0-9a-f]{64}$/;
