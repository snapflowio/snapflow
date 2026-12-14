/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	httpProtocolUrl,
	safeDisplayString,
} from '@snapflow/schemas/common/fields/string.field';
import { registryEndpoint } from '@snapflow/schemas/docker-registry/utils/registry-url.util';
import * as z from 'zod';
import { isPublicUrl } from '../../../common/utils/ip-address.util';

export const registryName = safeDisplayString.meta({
	description: 'Registry name',
});

export const registryUrl = z
	.string()
	.trim()
	.transform(registryEndpoint)
	.pipe(httpProtocolUrl)
	.meta({
		description:
			'Registry URL; a bare host such as docker.io or ghcr.io:5000/team is read as https (http for localhost)',
	});

export const publicRegistryUrl = registryUrl.refine(isPublicUrl, {
	error:
		'Must point at a public host, not localhost, a private network or a link-local address',
});

export const registryUsername = z
	.string()
	.meta({ description: 'Registry username' });

export const registryPassword = z
	.string()
	.meta({ description: 'Registry password' });

export const registryProject = z
	.string()
	.optional()
	.meta({ description: 'Registry project' });
