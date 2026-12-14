/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { httpProtocolUrl } from '@snapflow/schemas/common/fields/string.field';
import { registryEndpoint } from '@snapflow/schemas/docker-registry/utils/registry-url.util';
import { z } from 'zod';

export const registryUrlSchema = z
	.string()
	.trim()
	.min(1, 'Registry URL is required')
	.refine(
		(value) => httpProtocolUrl.safeParse(registryEndpoint(value)).success,
		'Invalid URL format (e.g., docker.io or https://gcr.io)'
	);
