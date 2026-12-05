/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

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
import type { CreateBuildInfoDto } from './create-build-info.dto';

export class CreateBuildInfoBridgeDto implements CreateBuildInfoDto {
	@IsString()
	@IsNotEmpty()
	@MaxLength(MAXIMUM_DOCKERFILE_LENGTH)
	dockerfileContent: string;

	@IsString({ each: true })
	@Matches(BUILD_CONTEXT_HASH_PATTERN, { each: true })
	@ArrayMaxSize(MAXIMUM_BUILD_CONTEXTS)
	@IsOptional()
	contextHashes?: string[];
}
