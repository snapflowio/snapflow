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
import { positiveInt32 } from '../../common/dto/fields/number.field';
import { cpuClassSchema } from '../../machine/enums/cpu-class.enum';

export const resizeWorkloadSchema = contract(
	'ResizeSandbox',
	z.strictObject({
		cpu: positiveInt32.optional().meta({
			description: 'CPU cores to allocate to the sandbox (minimum: 1)',
			example: 2,
		}),
		cpuClass: cpuClassSchema.optional(),
		memory: positiveInt32.optional().meta({
			description: 'Memory in GB to allocate to the sandbox (minimum: 1)',
			example: 4,
		}),
		disk: positiveInt32.optional().meta({
			description:
				'Disk space in GB to allocate to the sandbox (can only be increased)',
			example: 20,
		}),
	})
);

export type ResizeWorkloadDto = z.output<typeof resizeWorkloadSchema>;
