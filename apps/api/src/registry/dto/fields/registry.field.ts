/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { httpProtocolUrl } from '@snapflow/schemas/common/fields/string.field';
import {
	registryHostField,
	registryImagePrefixField,
	registryNameField,
	registryUsernameField,
} from '@snapflow/schemas/registry/schemas/registry-fields.schema';
import { registryEndpoint } from '@snapflow/schemas/registry/utils/registry-url.util';
import * as z from 'zod';

export const registryName = registryNameField.meta({
	description: 'Registry name',
	example: 'My Docker Hub',
});

export const registryHost = registryHostField.meta({
	description: 'Registry host or host:port; empty means Docker Hub',
	example: 'ghcr.io',
});

export const platformRegistryUrl = z
	.string()
	.trim()
	.transform(registryEndpoint)
	.pipe(httpProtocolUrl)
	.meta({
		description:
			'Registry URL; a bare host such as docker.io or registry:5000 is read as https (http for localhost)',
	});

export const registryUsername = registryUsernameField.meta({
	description: 'Registry username; case is kept (Amazon ECR role ARNs too)',
	example: 'octocat',
});

export const registryPassword = z
	.string()
	.meta({ description: 'Registry password or access token' });

export const registryImagePrefix = registryImagePrefixField.meta({
	description: 'Namespace images are pulled from and pushed to',
	example: 'my-team',
});
