/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MAXIMUM_DOCUMENT_MEBIBYTES } from '../constants/registry-request.constants';

export class RegistryImageError extends Error {}

export const REGISTRY_IMAGE_ERRORS = {
	credentialsRejected: (image: string, host: string) =>
		new RegistryImageError(
			`${host} rejected the registry credentials for ${image}. Check the username, password and image name, then deploy again.`
		),
	credentialsRequired: (image: string, host: string) =>
		new RegistryImageError(
			`${host} does not allow anonymous pulls of ${image}. Check the image name, or add credentials to the docker source or a registry for ${host}, then deploy again.`
		),
	unreachable: (image: string, host: string, cause: unknown) =>
		new RegistryImageError(
			`Could not connect to ${host} to resolve ${image}. Check the registry URL and that the registry is reachable, then deploy again.`,
			{ cause }
		),
	unresolved: (image: string, status: number) =>
		new RegistryImageError(
			`Could not resolve the image digest of ${image}: the registry answered HTTP ${status}. Check the image name and tag, then deploy again.`
		),
	rateLimited: (image: string, host: string, hasRegistry: boolean) =>
		new RegistryImageError(
			`${host} limits how often images are read, and the limit is reached for ${image}. ${
				hasRegistry
					? 'Try again later.'
					: `Add a registry with an account for ${host} to use your own limit, or try again later.`
			}`
		),
	oversized: (image: string) =>
		new RegistryImageError(
			`The manifest or configuration of ${image} is larger than ${MAXIMUM_DOCUMENT_MEBIBYTES} MiB. Build the image with fewer labels or layers, then deploy again.`
		),
	unsupportedPlatform: (image: string, platform: string) =>
		new RegistryImageError(
			`${image} has no ${platform} version, so no machine can run it. Publish the image for ${platform} or use another image, then deploy again.`
		),
	unreadable: (image: string) =>
		new RegistryImageError(
			`Could not read the configuration of ${image} from its registry. Check that the image is a container image for Linux, then deploy again.`
		),
} as const;
