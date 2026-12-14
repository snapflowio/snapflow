/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { safeDisplayString } from '@snapflow/schemas/common/fields/string.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { nonnegativeInteger } from '../../common/dto/fields/number.field';
import { GpuType, gpuTypeSchema } from '../../machine/enums/gpu-type.enum';
import {
	SNAPSHOT_ENTRYPOINT_DESCRIPTION,
	SNAPSHOT_GPU_LIMITS,
} from '../constants/snapshot.constants';
import { createBuildInfoSchema } from './create-build-info.dto';

export const createSnapshotSchema = contract(
	'CreateSnapshot',
	z.strictObject({
		name: safeDisplayString.meta({
			description: 'The name of the snapshot',
			example: 'ubuntu-4vcpu-8ram-100gb',
		}),
		imageName: z.string().optional().meta({
			description: 'The image name of the snapshot',
			example: 'ubuntu:24.04',
		}),
		entrypoint: z
			.array(z.string())
			.optional()
			.meta({
				description: SNAPSHOT_ENTRYPOINT_DESCRIPTION,
				example: ['sleep', 'infinity'],
			}),
		cpu: nonnegativeInteger.optional().meta({
			description: 'CPU cores allocated to the resulting sandbox',
			example: 1,
		}),
		gpu: nonnegativeInteger
			.max(SNAPSHOT_GPU_LIMITS.MAXIMUM_GPUS)
			.optional()
			.meta({
				description: 'GPU units allocated to the resulting sandbox',
				example: 0,
			}),
		gpuType: z
			.array(gpuTypeSchema)
			.length(SNAPSHOT_GPU_LIMITS.GPU_TYPE_PREFERENCES)
			.optional()
			.meta({
				description: 'Preferred GPU type for the resulting sandbox.',
				example: [GpuType.H100],
			}),
		memory: nonnegativeInteger.optional().meta({
			description: 'Memory allocated to the resulting sandbox in GB',
			example: 1,
		}),
		disk: nonnegativeInteger.optional().meta({
			description: 'Disk space allocated to the sandbox in GB',
			example: 3,
		}),
		buildInfo: createBuildInfoSchema
			.optional()
			.meta({ description: 'Build information for the snapshot' }),
	})
);

export type CreateSnapshotDto = z.output<typeof createSnapshotSchema>;
