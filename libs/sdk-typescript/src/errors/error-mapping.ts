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

import {
	EDGE_ERROR_HEADER,
	EdgeErrorCode,
} from '@snapflow/schemas/networking/constants/edge-error.constants';
import { isRecord, optionalString } from '../utils/record';
import { HttpStatus } from './error-catalog';
import { createSandboxPlacementError } from './sandbox-placement-error';
import {
	createRequestSnapflowError,
	createSnapflowError,
	type SnapflowError,
	type SnapflowRequestError,
} from './snapflow-error';

const MESSAGE_SEPARATOR = ', ';

export const SANDBOX_UNREACHABLE_MESSAGE =
	'The sandbox does not answer. It may be stopped, or its machine may be offline. Call sandbox.get() to see its state, then start it or wait for its machine.';

const UNREACHABLE_EDGE_ERRORS: ReadonlySet<string> = new Set([
	EdgeErrorCode.HOST_NOT_RUNNING,
	EdgeErrorCode.NO_READY_BACKEND,
	EdgeErrorCode.TARGET_UNAVAILABLE,
	EdgeErrorCode.UPSTREAM_UNAVAILABLE,
]);

function extractErrorCode(body: unknown): string | undefined {
	if (!isRecord(body)) return undefined;
	const { code } = body;
	return optionalString(code);
}

function bodyMessage(body: unknown): string | undefined {
	if (!isRecord(body)) return undefined;
	const { message } = body;
	if (Array.isArray(message)) {
		return message
			.filter((item): item is string => typeof item === 'string')
			.join(MESSAGE_SEPARATOR);
	}
	return optionalString(message);
}

function statusMessage(response: Response): string {
	const reason = response.statusText ? ` (${response.statusText})` : '';
	return `The Snapflow API request failed with status ${response.status}${reason}`;
}

function createResponseSnapflowError(
	body: unknown,
	response: Response
): SnapflowError {
	const message = bodyMessage(body) || statusMessage(response);
	const errorCode = extractErrorCode(body);
	const placementError = isRecord(body)
		? createSandboxPlacementError(body, errorCode, message, response)
		: undefined;
	return (
		placementError ??
		createSnapflowError(message, {
			status: response.status,
			headers: response.headers,
			code: errorCode,
			cause: body,
		})
	);
}

export function toSnapflowError(
	error: unknown,
	response: Response | undefined
): SnapflowRequestError {
	if (response && !response.ok) {
		return createResponseSnapflowError(error, response);
	}
	return createRequestSnapflowError(error);
}

function guestUnreachable({ status, headers }: Response): boolean {
	return (
		status === HttpStatus.BAD_GATEWAY ||
		UNREACHABLE_EDGE_ERRORS.has(headers.get(EDGE_ERROR_HEADER) ?? '')
	);
}

export function toToolboxSnapflowError(
	error: unknown,
	response: Response | undefined
): SnapflowRequestError {
	if (response && guestUnreachable(response) && !bodyMessage(error)) {
		return createSnapflowError(SANDBOX_UNREACHABLE_MESSAGE, {
			status: response.status,
			headers: response.headers,
			code: response.headers.get(EDGE_ERROR_HEADER) ?? undefined,
			cause: error,
		});
	}
	return toSnapflowError(error, response);
}
