/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { STATUS_CODES } from 'node:http';
import { HttpStatus } from '@nestjs/common';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import {
	API_ERROR_CODE_SCHEMA_NAME,
	API_ERROR_CODES,
	COMMON_ERROR_MESSAGES,
} from '../constants/api-error-code.constants';
import { CommonErrorCode } from '../enums/common-error-code.enum';

const API_ERROR_SCHEMA_NAME = 'ApiError';

export const apiErrorCodeSchema = contract(
	API_ERROR_CODE_SCHEMA_NAME,
	z.enum(API_ERROR_CODES)
);

export const apiErrorSchema = contract(
	API_ERROR_SCHEMA_NAME,
	z.looseObject({
		statusCode: z.int().meta({
			description: 'HTTP status code of the response',
			example: HttpStatus.NOT_FOUND,
		}),
		error: z.string().meta({
			description: 'HTTP reason phrase for the status code',
			example: STATUS_CODES[HttpStatus.NOT_FOUND],
		}),
		code: apiErrorCodeSchema.meta({
			description:
				'Stable machine-readable error code. Branch on this value, never on the message text.',
			example: CommonErrorCode.NOT_FOUND,
		}),
		message: z.string().meta({
			description:
				'Human-readable explanation of what went wrong and what to do next',
			example: COMMON_ERROR_MESSAGES[CommonErrorCode.NOT_FOUND],
		}),
		errors: z
			.array(z.string())
			.optional()
			.meta({
				description: `Individual field failures when code is ${CommonErrorCode.VALIDATION_FAILED}`,
			}),
		path: z.string().meta({ description: 'Request path that failed' }),
		timestamp: z.iso
			.datetime()
			.meta({ description: 'Time the error occurred' }),
	})
);

export type ApiErrorDto = z.input<typeof apiErrorSchema>;
