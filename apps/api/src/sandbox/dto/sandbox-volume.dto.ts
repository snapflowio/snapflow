/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ApiProperty, ApiPropertyOptional, ApiSchema } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';
import type { SandboxVolumeMount } from '../types/sandbox-storage.types';

@ApiSchema({ name: 'SandboxVolume' })
export class SandboxVolume implements SandboxVolumeMount {
	@ApiProperty({
		description:
			'The ID or name of the volume. Resolved to the volume ID on sandbox create.',
		example: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
	})
	@IsString()
	@IsNotEmpty()
	volumeId: string;

	@ApiProperty({
		description: 'The mount path for the volume',
		example: '/data',
	})
	@IsString()
	mountPath: string;

	@ApiPropertyOptional({
		description:
			'Optional relative directory within the block volume to mount. When omitted, the entire volume is mounted.',
		example: 'users/alice',
	})
	@IsOptional()
	@IsString()
	subpath?: string;
}
