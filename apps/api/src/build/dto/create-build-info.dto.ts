/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { APPLICATION_LIMITS } from '@snapflow/schemas/application/constants/application.constants';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import {
	BUILD_CONTEXT_HASH_PATTERN,
	MAXIMUM_BUILD_CONTEXTS,
} from '../../object-storage/constants/build-context.constants';
import { BUILD_INFO_DESCRIPTIONS, BUILD_INFO_EXAMPLES } from './build-info.dto';

export const createBuildInfoSchema = contract(
	'CreateBuildInfo',
	z.strictObject({
		dockerfileContent: z
			.string()
			.nonempty()
			.max(APPLICATION_LIMITS.DOCKERFILE_LENGTH)
			.meta({
				description: BUILD_INFO_DESCRIPTIONS.dockerfileContent,
				example: BUILD_INFO_EXAMPLES.dockerfileContent,
			}),
		contextHashes: z
			.array(z.string().regex(BUILD_CONTEXT_HASH_PATTERN))
			.max(MAXIMUM_BUILD_CONTEXTS)
			.optional()
			.meta({
				description: BUILD_INFO_DESCRIPTIONS.contextHashes,
				example: BUILD_INFO_EXAMPLES.contextHashes,
			}),
	})
);

export type CreateBuildInfoDto = z.output<typeof createBuildInfoSchema>;
