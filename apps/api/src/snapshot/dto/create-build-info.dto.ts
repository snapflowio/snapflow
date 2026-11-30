/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ApiProperty, ApiPropertyOptional, ApiSchema } from '@nestjs/swagger';
import {
	ArrayMaxSize,
	IsNotEmpty,
	IsOptional,
	IsString,
	Matches,
	MaxLength,
} from 'class-validator';
import {
	BUILD_CONTEXT_HASH_PATTERN,
	MAXIMUM_BUILD_CONTEXTS,
	MAXIMUM_DOCKERFILE_LENGTH,
} from '../../object-storage/constants/build-context.constants';

@ApiSchema({ name: 'CreateBuildInfo' })
export class CreateBuildInfoDto {
	@ApiProperty({
		description: 'The Dockerfile content used for the build',
		example:
			'FROM node:14\nWORKDIR /app\nCOPY . .\nRUN npm install\nCMD ["npm", "start"]',
	})
	@IsString()
	@IsNotEmpty()
	@MaxLength(MAXIMUM_DOCKERFILE_LENGTH)
	dockerfileContent: string;

	@ApiPropertyOptional({
		description: 'The context hashes used for the build',
		type: [String],
		example: ['hash1', 'hash2'],
	})
	@IsString({ each: true })
	@Matches(BUILD_CONTEXT_HASH_PATTERN, { each: true })
	@ArrayMaxSize(MAXIMUM_BUILD_CONTEXTS)
	@IsOptional()
	contextHashes?: string[];
}
