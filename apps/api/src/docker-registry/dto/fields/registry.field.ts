/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { safeDisplayString } from '@snapflow/schemas/common/fields/string.field';
import * as z from 'zod';
import { isPublicUrl } from '../../../common/utils/ip-address.util';
import { REGISTRY_URL_PROTOCOL_PATTERN } from '../../constants/docker-registry-url.constants';

export const registryName = safeDisplayString.meta({
	description: 'Registry name',
});

export const registryUrl = z
	.url({ protocol: REGISTRY_URL_PROTOCOL_PATTERN })
	.meta({ description: 'Registry URL' });

export const publicRegistryUrl = registryUrl.refine(isPublicUrl, {
	message:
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
