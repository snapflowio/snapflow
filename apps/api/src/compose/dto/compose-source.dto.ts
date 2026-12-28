/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import {
	COMPOSE_DEFAULTS,
	COMPOSE_LIMITS,
} from '@snapflow/schemas/compose/constants/compose.constants';
import {
	composeFileField,
	composePathField,
} from '@snapflow/schemas/compose/fields/compose-source.field';
import * as z from 'zod';
import {
	saveGitProviderSourceShape,
	saveGitSourceShape,
} from '../../git-source/dto/git-source.dto';

const composePath = composePathField
	.default(COMPOSE_DEFAULTS.COMPOSE_PATH)
	.meta({
		description: 'Path of the Compose file inside the repository',
		example: COMPOSE_DEFAULTS.COMPOSE_PATH,
	});

export const saveComposeFileSchema = contract(
	'SaveComposeFile',
	z.strictObject({
		composeFile: composeFileField,
		expectedComposeFile: z
			.string()
			.max(COMPOSE_LIMITS.FILE_LENGTH)
			.optional()
			.meta({
				description:
					'Content the editor loaded; a different stored content fails with a conflict',
			}),
	})
);

export type SaveComposeFileDto = z.output<typeof saveComposeFileSchema>;

export const saveComposeGitProviderSourceSchema = contract(
	'SaveComposeGitProviderSource',
	z.strictObject({ ...saveGitProviderSourceShape, composePath })
);

export type SaveComposeGitProviderSourceDto = z.output<
	typeof saveComposeGitProviderSourceSchema
>;

export const saveComposeGitSourceSchema = contract(
	'SaveComposeGitSource',
	z.strictObject({ ...saveGitSourceShape, composePath })
);

export type SaveComposeGitSourceDto = z.output<
	typeof saveComposeGitSourceSchema
>;
