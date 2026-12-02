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
import { TRANSIENT_DATABASE_RETRY_AFTER_SECONDS } from '../../infra/database/constants/transaction-retry.constants';
import { isTransientDatabaseError } from '../../infra/database/utils/serializable-transaction.util';
import { FailedAuthenticationBlockedException } from '../../infra/rate-limit/exceptions/failed-authentication-blocked.exception';
import { REDIS_UNAVAILABLE_RETRY_AFTER_SECONDS } from '../../infra/redis/constants/redis.constants';
import { isRedisUnavailableError } from '../../infra/redis/utils/redis-unavailable.util';
import { COMMON_ERROR_MESSAGES } from '../constants/api-error-code.constants';
import { RETRY_AFTER_HEADER } from '../constants/header.constants';
import { CommonErrorCode } from '../enums/common-error-code.enum';
import { RetryAfterHttpException } from '../exceptions/retry-after-http.exception';
import { errorMessage } from '../utils/error/error.util';
import {
	apiErrorBody,
	type NormalizedErrorResponse,
	normalizeErrorResponse,
} from '../utils/error/http-exception-response.util';

function commonError(code: CommonErrorCode): NormalizedErrorResponse {
	return { details: {}, code, message: COMMON_ERROR_MESSAGES[code] };
}

function unwrapTransientAuthError(exception: unknown): unknown {
	if (
		!isAPIError(exception) ||
		exception.statusCode < HttpStatus.INTERNAL_SERVER_ERROR
	) {
		return exception;
	}
	const { cause } = exception;
	return isTransientDatabaseError(cause) || isRedisUnavailableError(cause)
		? cause
		: exception;
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
	private readonly logger = new Logger(AllExceptionsFilter.name);

	catch(thrown: unknown, host: ArgumentsHost): void {
		const exception = unwrapTransientAuthError(thrown);
		const ctx = host.switchToHttp();
		const response = ctx.getResponse<Response>();
		const request = ctx.getRequest<Request>();
		if (response.headersSent) {
			this.logger.error(exception);
			response.end();
			return;
		}
		if (request.socket.destroyed) {
			this.logger.warn(
				`${request.method} ${request.originalUrl} ended after the client disconnected: ${errorMessage(exception)}`
			);
			return;
		}

		let statusCode: number;
		let normalized: NormalizedErrorResponse;

		if (
			exception instanceof FailedAuthenticationBlockedException ||
			exception instanceof RetryAfterHttpException
		) {
			response.setHeader(RETRY_AFTER_HEADER, exception.retryAfterSeconds);
		}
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
		} else if (isTransientDatabaseError(exception)) {
			this.logger.warn(exception);
			statusCode = HttpStatus.SERVICE_UNAVAILABLE;
			normalized = commonError(CommonErrorCode.SERVICE_UNAVAILABLE);
			response.setHeader(
				RETRY_AFTER_HEADER,
				TRANSIENT_DATABASE_RETRY_AFTER_SECONDS
			);
		} else if (isRedisUnavailableError(exception)) {
			this.logger.warn(errorMessage(exception));
			statusCode = HttpStatus.SERVICE_UNAVAILABLE;
			normalized = commonError(CommonErrorCode.SERVICE_UNAVAILABLE);
			response.setHeader(
				RETRY_AFTER_HEADER,
				REDIS_UNAVAILABLE_RETRY_AFTER_SECONDS
			);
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
