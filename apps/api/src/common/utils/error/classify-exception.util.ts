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
import { HttpException, HttpStatus, type LogLevel } from '@nestjs/common';
import { isAPIError } from 'better-auth/api';
import { TRANSIENT_DATABASE_RETRY_AFTER_SECONDS } from '../../../infra/database/constants/transaction-retry.constants';
import { isTransientDatabaseError } from '../../../infra/database/utils/serializable-transaction.util';
import { FailedAuthenticationBlockedException } from '../../../infra/rate-limit/exceptions/failed-authentication-blocked.exception';
import { REDIS_UNAVAILABLE_RETRY_AFTER_SECONDS } from '../../../infra/redis/constants/redis.constants';
import { isRedisUnavailableError } from '../../../infra/redis/utils/redis-unavailable.util';
import { isTransientPlatformError } from '../../../machine-job/utils/transient-error.util';
import {
	SETTLEMENT_CHAIN_RETRY_AFTER_SECONDS,
	SETTLEMENT_CHAIN_UNAVAILABLE_RESPONSE,
} from '../../../settlement/constants/settlement.constants';
import { COMMON_ERROR_MESSAGES } from '../../constants/api-error-code.constants';
import { CommonErrorCode } from '../../enums/common-error-code.enum';
import { RetryAfterHttpException } from '../../exceptions/retry-after-http.exception';
import { isChainUnreachable } from './chain-unreachable.util';
import { errorMessage } from './error.util';
import {
	type NormalizedErrorResponse,
	normalizeErrorResponse,
} from './http-exception-response.util';

export interface ExceptionLog {
	level: Extract<LogLevel, 'warn' | 'error'>;
	payload: unknown;
}

export interface ClassifiedException {
	exception: unknown;
	statusCode: number;
	body: NormalizedErrorResponse;
	retryAfterSeconds?: number;
	log?: ExceptionLog;
}

export function commonErrorResponse(
	code: CommonErrorCode
): NormalizedErrorResponse {
	return { details: {}, code, message: COMMON_ERROR_MESSAGES[code] };
}

export function isTransientInfrastructureError(cause: unknown): boolean {
	return isTransientDatabaseError(cause) || isRedisUnavailableError(cause);
}

export function isRetryableWorkerError(error: unknown): boolean {
	return (
		isTransientInfrastructureError(error) || isTransientPlatformError(error)
	);
}

export function unwrapTransientAuthError(exception: unknown): unknown {
	if (
		!isAPIError(exception) ||
		exception.statusCode < HttpStatus.INTERNAL_SERVER_ERROR
	) {
		return exception;
	}
	const { cause } = exception;
	return isTransientInfrastructureError(cause) ? cause : exception;
}

export function classifyException(thrown: unknown): ClassifiedException {
	const exception = unwrapTransientAuthError(thrown);
	if (exception instanceof HttpException) {
		const statusCode = exception.getStatus();
		return {
			exception,
			statusCode,
			body: normalizeErrorResponse(
				exception.getResponse(),
				exception.message,
				statusCode
			),
			retryAfterSeconds:
				exception instanceof FailedAuthenticationBlockedException ||
				exception instanceof RetryAfterHttpException
					? exception.retryAfterSeconds
					: undefined,
		};
	}
	if (isAPIError(exception)) {
		return {
			exception,
			statusCode: exception.statusCode,
			body: normalizeErrorResponse(
				exception.body ?? {},
				exception.message,
				exception.statusCode
			),
		};
	}
	if (
		exception instanceof UniqueConstraintViolationException ||
		exception instanceof ForeignKeyConstraintViolationException
	) {
		return {
			exception,
			statusCode: HttpStatus.CONFLICT,
			body: commonErrorResponse(CommonErrorCode.CONFLICT),
			log: { level: 'warn', payload: exception },
		};
	}
	if (isTransientDatabaseError(exception)) {
		return {
			exception,
			statusCode: HttpStatus.SERVICE_UNAVAILABLE,
			body: commonErrorResponse(CommonErrorCode.SERVICE_UNAVAILABLE),
			retryAfterSeconds: TRANSIENT_DATABASE_RETRY_AFTER_SECONDS,
			log: { level: 'warn', payload: exception },
		};
	}
	if (isRedisUnavailableError(exception)) {
		return {
			exception,
			statusCode: HttpStatus.SERVICE_UNAVAILABLE,
			body: commonErrorResponse(CommonErrorCode.SERVICE_UNAVAILABLE),
			retryAfterSeconds: REDIS_UNAVAILABLE_RETRY_AFTER_SECONDS,
			log: { level: 'warn', payload: errorMessage(exception) },
		};
	}
	if (isChainUnreachable(exception)) {
		return {
			exception,
			statusCode: HttpStatus.SERVICE_UNAVAILABLE,
			body: normalizeErrorResponse(
				SETTLEMENT_CHAIN_UNAVAILABLE_RESPONSE,
				SETTLEMENT_CHAIN_UNAVAILABLE_RESPONSE.message,
				HttpStatus.SERVICE_UNAVAILABLE
			),
			retryAfterSeconds: SETTLEMENT_CHAIN_RETRY_AFTER_SECONDS,
			log: { level: 'warn', payload: errorMessage(exception) },
		};
	}
	return {
		exception,
		statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
		body: commonErrorResponse(CommonErrorCode.INTERNAL_ERROR),
		log: { level: 'error', payload: exception },
	};
}
