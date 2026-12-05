/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	applyDecorators,
	type HttpStatus,
	SerializeOptions,
} from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';
import type * as z from 'zod';

export interface ApiContractResponseOptions {
	status: HttpStatus;
	schema: z.ZodType;
	description?: string;
	isArray?: boolean;
}

export function ApiContractResponse({
	status,
	schema,
	description,
	isArray,
}: ApiContractResponseOptions): MethodDecorator & ClassDecorator {
	return applyDecorators(
		ApiResponse({ status, description, isArray, standardSchema: schema }),
		SerializeOptions({ schema })
	);
}
