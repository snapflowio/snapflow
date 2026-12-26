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

import { ApiErrorCode } from '@snapflow/api-client';
import { IDEMPOTENCY_KEY_HEADER } from '@snapflow/schemas/common/constants/idempotency.constants';
import { HttpStatus } from '../errors/error-catalog';
import { abortableDelay } from '../utils/async';
import { globalFetch, retryDelayMilliseconds } from '../utils/http';
import { parseJsonRecord } from '../utils/record';

export const DEFAULT_MAX_RETRIES = 2;
const INITIAL_BACKOFF_MILLISECONDS = 250;
const BACKOFF_FACTOR = 2;
const BACKOFF_JITTER_RATIO = 0.25;
const MAX_RETRY_DELAY_MILLISECONDS = 8_000;
const ATTEMPT_TIMEOUT_ERROR_NAME = 'TimeoutError';
const IDEMPOTENT_METHODS: ReadonlySet<string> = new Set([
	'GET',
	'HEAD',
	'PUT',
	'DELETE',
]);
const RETRYABLE_STATUSES: ReadonlySet<number> = new Set([
	HttpStatus.REQUEST_TIMEOUT,
	HttpStatus.TOO_EARLY,
	HttpStatus.TOO_MANY_REQUESTS,
	HttpStatus.BAD_GATEWAY,
	HttpStatus.SERVICE_UNAVAILABLE,
	HttpStatus.GATEWAY_TIMEOUT,
]);

const pendingRequests = new Set<Request>();
const answeredRequests = new WeakMap<Response, Request>();

async function send(
	baseFetch: typeof fetch,
	request: Request
): Promise<Response> {
	pendingRequests.add(request);
	try {
		const response = await baseFetch(request);
		answeredRequests.set(response, request);
		return response;
	} finally {
		pendingRequests.delete(request);
	}
}

function isReplayable(request: Request): boolean {
	return (
		IDEMPOTENT_METHODS.has(request.method) ||
		request.headers.has(IDEMPOTENCY_KEY_HEADER)
	);
}

async function isInProgressReplay(
	request: Request,
	response: Response
): Promise<boolean> {
	if (
		response.status !== HttpStatus.CONFLICT ||
		!request.headers.has(IDEMPOTENCY_KEY_HEADER)
	) {
		return false;
	}
	const { code } = parseJsonRecord(await response.clone().text()) ?? {};
	return code === ApiErrorCode.IdempotencyRequestInProgress;
}

function backoffMilliseconds(attempt: number): number {
	const backoff = Math.min(
		INITIAL_BACKOFF_MILLISECONDS * BACKOFF_FACTOR ** (attempt - 1),
		MAX_RETRY_DELAY_MILLISECONDS
	);
	return backoff * (1 - Math.random() * BACKOFF_JITTER_RATIO);
}

function isTransientFailure(error: unknown): boolean {
	return (
		error instanceof TypeError ||
		(error instanceof DOMException && error.name === ATTEMPT_TIMEOUT_ERROR_NAME)
	);
}

async function fetchAttempt(
	baseFetch: typeof fetch,
	request: Request,
	attempt: number,
	maxAttempts: number
): Promise<Response | undefined> {
	const isLastAttempt = attempt >= maxAttempts;
	let response: Response;
	try {
		response = await send(baseFetch, isLastAttempt ? request : request.clone());
	} catch (error) {
		if (isLastAttempt || request.signal.aborted || !isTransientFailure(error)) {
			throw error;
		}
		await abortableDelay(backoffMilliseconds(attempt), request.signal);
		return undefined;
	}
	const isRetryable =
		RETRYABLE_STATUSES.has(response.status) ||
		(await isInProgressReplay(request, response));
	if (isLastAttempt || !isRetryable) {
		return response;
	}
	await response.body?.cancel();
	await abortableDelay(
		retryDelayMilliseconds(
			response.headers,
			backoffMilliseconds(attempt),
			MAX_RETRY_DELAY_MILLISECONDS
		),
		request.signal
	);
	return undefined;
}

export function createRetryingFetch(
	baseFetch: typeof fetch = globalFetch,
	maxRetries = DEFAULT_MAX_RETRIES
): typeof fetch {
	const maxAttempts = maxRetries + 1;
	return async (input, init) => {
		const request = new Request(input, init);
		if (maxRetries === 0 || !isReplayable(request)) {
			return send(baseFetch, request);
		}
		for (let attempt = 1; ; attempt++) {
			const response = await fetchAttempt(
				baseFetch,
				request,
				attempt,
				maxAttempts
			);
			if (response) {
				return response;
			}
		}
	};
}
