/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { HttpException, HttpStatus } from '@nestjs/common';
import * as z from 'zod';
import { OutboundDestinationError } from '../../infra/outbound/exceptions/outbound-destination.exception';
import { OutboundResponseSizeError } from '../../infra/outbound/exceptions/outbound-response-size.exception';
import { GIT_PROVIDER_ERRORS } from '../exceptions/git-provider.exception';

const REASON = {
	TIMEOUT: 'it did not answer in time',
	UNREADABLE: 'its answer does not look like a git server',
	RATE_LIMITED: 'it received too many requests; try again later',
	UNREACHABLE: 'the connection failed',
} as const;

const TIMEOUT_ERROR_NAMES: ReadonlySet<string> = new Set([
	'AbortError',
	'TimeoutError',
	'ConnectTimeoutError',
	'HeadersTimeoutError',
	'BodyTimeoutError',
]);

const NO_REQUESTS_LEFT = '0';
const RATE_LIMIT_MESSAGE = /rate limit/i;

const rateLimitedSchema = z.object({
	response: z.object({
		headers: z.object({
			'retry-after': z.coerce.string().optional(),
			'x-ratelimit-remaining': z.coerce.string().optional(),
		}),
	}),
});

export function responseStatus(error: unknown): number | null {
	return error instanceof Error &&
		'status' in error &&
		typeof error.status === 'number' &&
		!(error.cause instanceof Error)
		? error.status
		: null;
}

export function isRateLimited(error: unknown): boolean {
	switch (responseStatus(error)) {
		case HttpStatus.TOO_MANY_REQUESTS:
			return true;
		case HttpStatus.FORBIDDEN: {
			const headers = rateLimitedSchema.safeParse(error).data?.response.headers;
			return (
				headers?.['retry-after'] !== undefined ||
				headers?.['x-ratelimit-remaining'] === NO_REQUESTS_LEFT ||
				(error instanceof Error && RATE_LIMIT_MESSAGE.test(error.message))
			);
		}
		default:
			return false;
	}
}

export async function nullWhenMissing<Result>(
	run: () => Promise<Result>
): Promise<Result | null> {
	try {
		return await run();
	} catch (error) {
		if (responseStatus(error) === HttpStatus.NOT_FOUND) return null;
		throw error;
	}
}

function statusError(status: number, host: string): HttpException {
	switch (status) {
		case HttpStatus.UNAUTHORIZED:
		case HttpStatus.FORBIDDEN:
			return GIT_PROVIDER_ERRORS.accessRefused(host);
		case HttpStatus.NOT_FOUND:
			return GIT_PROVIDER_ERRORS.repositoryNotFound();
		default:
			return GIT_PROVIDER_ERRORS.requestFailed(
				host,
				`it answered with status ${status}`
			);
	}
}

function failureReason(error: unknown): string {
	if (
		error instanceof OutboundDestinationError ||
		error instanceof OutboundResponseSizeError
	) {
		return error.message;
	}
	if (error instanceof z.ZodError || error instanceof SyntaxError) {
		return REASON.UNREADABLE;
	}
	return error instanceof Error && TIMEOUT_ERROR_NAMES.has(error.name)
		? REASON.TIMEOUT
		: REASON.UNREACHABLE;
}

export function gitRequestError(error: unknown, host: string): HttpException {
	if (error instanceof HttpException) return error;
	if (isRateLimited(error)) {
		return GIT_PROVIDER_ERRORS.requestFailed(host, REASON.RATE_LIMITED);
	}
	const status = responseStatus(error);
	if (status !== null) return statusError(status, host);
	const source =
		error instanceof Error && error.cause instanceof Error
			? error.cause
			: error;
	return GIT_PROVIDER_ERRORS.requestFailed(host, failureReason(source));
}
