/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import type { BuildInfo } from '../entities/build-info.entity';

export const BUILD_INFO_EXAMPLES = {
	dockerfileContent:
		'FROM node:14\nWORKDIR /app\nCOPY . .\nRUN npm install\nCMD ["npm", "start"]',
	contextHashes: ['hash1', 'hash2'],
	snapshotRef: 'snapflowio/sandbox:latest',
} as const;

export const BUILD_INFO_DESCRIPTIONS = {
	dockerfileContent: 'The Dockerfile content used for the build',
	contextHashes: 'The context hashes used for the build',
} as const;

export const buildInfoSchema = contract(
	'BuildInfo',
	z.object({
		dockerfileContent: z.string().optional().meta({
			description: BUILD_INFO_DESCRIPTIONS.dockerfileContent,
			example: BUILD_INFO_EXAMPLES.dockerfileContent,
		}),
		contextHashes: z.array(z.string()).optional().meta({
			description: BUILD_INFO_DESCRIPTIONS.contextHashes,
			example: BUILD_INFO_EXAMPLES.contextHashes,
		}),
		createdAt: z.iso.datetime().meta({ description: 'The creation timestamp' }),
		updatedAt: z.iso
			.datetime()
			.meta({ description: 'The last update timestamp' }),
		snapshotRef: z.string().meta({
			description: 'The snapshot reference',
			example: BUILD_INFO_EXAMPLES.snapshotRef,
		}),
	})
);

export type BuildInfoDto = z.input<typeof buildInfoSchema>;

export function toBuildInfoDto(buildInfo: BuildInfo): BuildInfoDto {
	return {
		dockerfileContent: buildInfo.dockerfileContent ?? undefined,
		contextHashes: buildInfo.contextHashes ?? undefined,
		createdAt: buildInfo.createdAt.toISOString(),
		updatedAt: buildInfo.updatedAt.toISOString(),
		snapshotRef: buildInfo.snapshotRef,
	};
}
