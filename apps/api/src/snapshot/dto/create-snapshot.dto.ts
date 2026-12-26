/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { gpuTypeSchema } from '@snapflow/schemas/gpu/schemas/gpu-type.schema';
import { pinnedImageReferenceField } from '@snapflow/schemas/registry/fields/image-reference.field';
import { snapshotName } from '@snapflow/schemas/snapshot/fields/snapshot-name.field';
import * as z from 'zod';
import { createBuildInfoSchema } from '../../build/dto/create-build-info.dto';
import {
	nonnegativeInteger,
	positiveInt32,
} from '../../common/dto/fields/number.field';
import {
	SNAPSHOT_ENTRYPOINT_DESCRIPTION,
	SNAPSHOT_GPU_LIMITS,
} from '../constants/snapshot.constants';

export const createSnapshotSchema = contract(
	'CreateSnapshot',
	z.strictObject({
		name: snapshotName.meta({
			description: 'The name of the snapshot',
			example: 'ubuntu-4vcpu-8ram-100gb',
		}),
		imageName: pinnedImageReferenceField.optional().meta({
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
		cpu: positiveInt32.optional().meta({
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
				example: ['rtx_4090'],
			}),
		memory: positiveInt32.optional().meta({
			description: 'Memory allocated to the resulting sandbox in GB',
			example: 1,
		}),
		disk: positiveInt32.optional().meta({
			description: 'Disk space allocated to the sandbox in GB',
			example: 3,
		}),
		buildInfo: createBuildInfoSchema
			.optional()
			.meta({ description: 'Build information for the snapshot' }),
	})
);

export type CreateSnapshotDto = z.output<typeof createSnapshotSchema>;
