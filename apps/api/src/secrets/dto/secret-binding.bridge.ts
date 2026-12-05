/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	IsInt,
	IsOptional,
	IsString,
	IsUUID,
	Matches,
	MaxLength,
	Min,
} from 'class-validator';
import {
	SECRET_ENVIRONMENT_NAME_PATTERN,
	SECRET_LIMITS,
	SECRET_RESOURCE_VERSION_INITIAL,
} from '../constants/secret.constants';
import type { SecretBindingDto } from './secret.dto';

export class SecretBindingBridgeDto implements SecretBindingDto {
	@IsString()
	@Matches(SECRET_ENVIRONMENT_NAME_PATTERN)
	@MaxLength(SECRET_LIMITS.ENVIRONMENT_NAME_MAX_LENGTH)
	name: string;

	@IsUUID()
	secretId: string;

	@IsOptional()
	@IsInt()
	@Min(SECRET_RESOURCE_VERSION_INITIAL)
	version?: number;
}
