/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { HttpStatus } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';
import * as z from 'zod';
import type { PlacementErrorSchema } from '../../workload/dto/placement-error.dto';

const PLACEMENT_CONFLICT_DESCRIPTION =
	'The placement cannot proceed; the code names the reason';

export function ApiPlacementConflictResponse(
	...errors: [PlacementErrorSchema, ...PlacementErrorSchema[]]
): MethodDecorator & ClassDecorator {
	return ApiResponse({
		status: HttpStatus.CONFLICT,
		description: PLACEMENT_CONFLICT_DESCRIPTION,
		standardSchema: z.discriminatedUnion('code', errors),
	});
}
