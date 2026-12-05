/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { getSchemaPath } from '@nestjs/swagger';
import { contractId } from '@snapflow/schemas/common/utils/contract.util';
import type * as z from 'zod';

export function schemaRef(schema: z.ZodType) {
	return { $ref: getSchemaPath(contractId(schema)) };
}

export function componentRef(schema: z.ZodType) {
	return { allOf: [schemaRef(schema)] };
}

export const NULLABLE_DATE = {
	type: String,
	format: 'date-time',
	nullable: true,
} as const;
