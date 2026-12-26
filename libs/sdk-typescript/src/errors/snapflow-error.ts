/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type { DeploymentListItem } from '@snapflow/api-client';
import { HttpStatus, nextStepFor, SdkErrorCode } from './error-catalog';

export interface SnapflowErrorOptions {
	status?: number;
	code?: string;
	headers?: Headers;
	cause?: unknown;
	nextStep?: string;
}

export class SnapflowError extends Error {
	public readonly status?: number;
	public readonly code?: string;
	public readonly headers?: Headers;
	public readonly nextStep?: string;

	constructor(message: string, options: SnapflowErrorOptions = {}) {
		super(message, { cause: options.cause });
		this.name = new.target.name;
		this.status = options.status;
		this.code = options.code;
		this.headers = options.headers;
		this.nextStep =
			options.nextStep ?? nextStepFor(options.code, options.status);
	}
}

export class SnapflowValidationError extends SnapflowError {}

export class SnapflowAuthenticationError extends SnapflowError {}

export class SnapflowPaymentRequiredError extends SnapflowError {}

export class SnapflowPermissionError extends SnapflowError {}

export class SnapflowNotFoundError extends SnapflowError {}

export class SnapflowConflictError extends SnapflowError {}

export class SnapflowRateLimitError extends SnapflowError {}

export class SnapflowServerError extends SnapflowError {}

export class SnapflowTimeoutError extends SnapflowError {}

export class SnapflowConnectionError extends SnapflowError {}

export class SnapflowConfigurationError extends SnapflowError {}

export class SnapflowWebhookVerificationError extends SnapflowError {}

export class SnapflowWaitTimeoutError extends SnapflowTimeoutError {
	public readonly state?: string;

	constructor(message: string, code: SdkErrorCode, state?: string) {
		super(state === undefined ? message : `${message}; it is still ${state}`, {
			code,
		});
		this.state = state;
	}
}

export class SnapflowDeploymentError extends SnapflowError {
	public readonly deployment: DeploymentListItem;

	constructor(deployment: DeploymentListItem) {
		super(
			`Deployment ${deployment.id} ended as ${deployment.status}${deployment.errorMessage ? `: ${deployment.errorMessage}` : ''}`,
			{ code: SdkErrorCode.DEPLOYMENT_FAILED }
		);
		this.deployment = deployment;
	}
}

const STATUS_ERRORS: Readonly<Record<number, typeof SnapflowError>> = {
	[HttpStatus.BAD_REQUEST]: SnapflowValidationError,
	[HttpStatus.UNAUTHORIZED]: SnapflowAuthenticationError,
	[HttpStatus.PAYMENT_REQUIRED]: SnapflowPaymentRequiredError,
	[HttpStatus.FORBIDDEN]: SnapflowPermissionError,
	[HttpStatus.NOT_FOUND]: SnapflowNotFoundError,
	[HttpStatus.REQUEST_TIMEOUT]: SnapflowTimeoutError,
	[HttpStatus.CONFLICT]: SnapflowConflictError,
	[HttpStatus.UNPROCESSABLE_ENTITY]: SnapflowValidationError,
	[HttpStatus.TOO_MANY_REQUESTS]: SnapflowRateLimitError,
};

export function errorClassFor(status?: number): typeof SnapflowError {
	if (status === undefined) return SnapflowError;
	if (status >= HttpStatus.INTERNAL_SERVER_ERROR) return SnapflowServerError;
	return STATUS_ERRORS[status] ?? SnapflowError;
}

export function createSnapflowError(
	message: string,
	options: SnapflowErrorOptions = {}
): SnapflowError {
	const ErrorClass = errorClassFor(options.status);
	return new ErrorClass(message, options);
}

export const TIMEOUT_ERROR_NAME = 'TimeoutError';
const ABORT_ERROR_NAME = 'AbortError';
const TIMEOUT_MESSAGE = 'The request to the Snapflow API timed out';
const CONNECTION_MESSAGE = 'Could not reach Snapflow';

export type SnapflowAbortError = Error & {
	readonly name: typeof ABORT_ERROR_NAME;
};

export type SnapflowRequestError = SnapflowError | SnapflowAbortError;

export function isAbortError(error: unknown): error is SnapflowAbortError {
	return error instanceof Error && error.name === ABORT_ERROR_NAME;
}

export function createRequestSnapflowError(
	error: unknown
): SnapflowRequestError {
	if (error instanceof SnapflowError || isAbortError(error)) {
		return error;
	}
	if (error instanceof Error && error.name === TIMEOUT_ERROR_NAME) {
		return new SnapflowTimeoutError(TIMEOUT_MESSAGE, {
			code: SdkErrorCode.REQUEST_TIMEOUT,
			cause: error,
		});
	}
	return new SnapflowConnectionError(
		`${CONNECTION_MESSAGE}: ${connectionDetail(error)}`,
		{
			code: SdkErrorCode.CONNECTION_FAILED,
			cause: error,
		}
	);
}

function connectionDetail(error: unknown): string {
	if (!(error instanceof Error)) return String(error);
	const { cause } = error;
	return (cause instanceof Error && cause.message) || error.message;
}
