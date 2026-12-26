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
	HttpCode,
	type HttpStatus,
	SerializeOptions,
} from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';
import type * as z from 'zod';

type ContractStatus = HttpStatus.OK | HttpStatus.CREATED | HttpStatus.ACCEPTED;

interface ApiContractResponseOptions {
	status: ContractStatus;
	schema: z.ZodType;
	description?: string;
	isArray?: boolean;
}

export function ApiContractResponse({
	status,
	schema,
	description,
	isArray,
}: ApiContractResponseOptions): MethodDecorator {
	return applyDecorators(
		HttpCode(status),
		ApiResponse({ status, description, isArray, standardSchema: schema }),
		SerializeOptions({ schema })
	);
}
