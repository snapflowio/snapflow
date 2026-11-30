/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	ForeignKeyConstraintViolationException,
	UniqueConstraintViolationException,
} from '@mikro-orm/core';
import {
	ArgumentsHost,
	Catch,
	ExceptionFilter,
	HttpException,
	HttpStatus,
	Logger,
} from '@nestjs/common';
import { isAPIError } from 'better-auth/api';
import { Request, Response } from 'express';
import { COMMON_ERROR_MESSAGES } from '../constants/api-error-code.constants';
import { CommonErrorCode } from '../enums/common-error-code.enum';
import {
	apiErrorBody,
	type NormalizedErrorResponse,
	normalizeErrorResponse,
} from '../utils/error/http-exception-response.util';

function commonError(code: CommonErrorCode): NormalizedErrorResponse {
	return { details: {}, code, message: COMMON_ERROR_MESSAGES[code] };
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
	private readonly logger = new Logger(AllExceptionsFilter.name);

	catch(exception: unknown, host: ArgumentsHost): void {
		const ctx = host.switchToHttp();
		const response = ctx.getResponse<Response>();
		const request = ctx.getRequest<Request>();
		if (response.headersSent) {
			this.logger.error(exception);
			response.end();
			return;
		}

		let statusCode: number;
		let normalized: NormalizedErrorResponse;

		if (exception instanceof HttpException) {
			statusCode = exception.getStatus();
			normalized = normalizeErrorResponse(
				exception.getResponse(),
				exception.message,
				statusCode
			);
		} else if (isAPIError(exception)) {
			statusCode = exception.statusCode;
			normalized = normalizeErrorResponse(
				exception.body ?? {},
				exception.message,
				statusCode
			);
		} else if (
			exception instanceof UniqueConstraintViolationException ||
			exception instanceof ForeignKeyConstraintViolationException
		) {
			this.logger.warn(exception);
			statusCode = HttpStatus.CONFLICT;
			normalized = commonError(CommonErrorCode.CONFLICT);
		} else {
			this.logger.error(exception);
			statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
			normalized = commonError(CommonErrorCode.INTERNAL_ERROR);
		}

		response
			.status(statusCode)
			.json(apiErrorBody(request.originalUrl, statusCode, normalized));
	}
}
