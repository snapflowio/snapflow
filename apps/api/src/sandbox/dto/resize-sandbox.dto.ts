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
import { positiveInteger } from '../../common/dto/fields/number.field';

export const resizeSandboxSchema = contract(
	'ResizeSandbox',
	z.strictObject({
		cpu: positiveInteger.optional().meta({
			description: 'CPU cores to allocate to the sandbox (minimum: 1)',
			example: 2,
		}),
		memory: positiveInteger.optional().meta({
			description: 'Memory in GB to allocate to the sandbox (minimum: 1)',
			example: 4,
		}),
		disk: positiveInteger.optional().meta({
			description:
				'Disk space in GB to allocate to the sandbox (can only be increased)',
			example: 20,
		}),
	})
);

export type ResizeSandboxDto = z.output<typeof resizeSandboxSchema>;
