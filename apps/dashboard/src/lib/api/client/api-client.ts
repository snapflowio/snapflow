/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ApiErrorCode } from '@snapflow/api-client';
import { client } from '@snapflow/api-client/client.gen';
import { ORGANIZATION_CONTEXT_HEADER } from '@snapflow/organization-access';
import { IDEMPOTENCY_KEY_HEADER } from '@snapflow/schemas/common/constants/idempotency.constants';
import { createRetryingFetch } from '@snapflow/sdk/retrying-fetch';
import { reauthentication } from '#lib/api/auth/reauthentication.ts';
import {
	type Fetcher,
	withSecondFactorStepUp,
} from '#lib/api/auth/second-factor-fetch.ts';
import {
	ClientErrorCode,
	HttpStatus,
	isRetryableStatus,
} from '#lib/api/errors/error-catalog.ts';
import { SnapflowError } from '#lib/api/errors/snapflow-error.ts';
import { API_BASE_PATH } from '#lib/config/service-paths.ts';
import {
	activeOrganizationContext,
	isOrganizationContextChanged,
} from './organization-context.ts';
import { fetchUntilStalled } from './stall-fetch.ts';

export const REQUEST_TIMEOUT_MILLISECONDS = 30_000;
const STATE_CHANGE_TIMEOUT_MILLISECONDS = 120_000;
const ROLLOUT_TIMEOUT_MILLISECONDS = 660_000;
const GATEWAY_FAILURE_STATUSES: ReadonlySet<number> = new Set([
	HttpStatus.BAD_GATEWAY,
	HttpStatus.GATEWAY_TIMEOUT,
]);
const AMBIGUOUS_FAILURE_STATUSES: ReadonlySet<number | null> = new Set([
	...GATEWAY_FAILURE_STATUSES,
	HttpStatus.SERVICE_UNAVAILABLE,
]);
const IF_MATCH_HEADER = 'If-Match';

const AMBIGUOUS_FAILURE_CODES: ReadonlySet<string | null> = new Set([
	ClientErrorCode.TIMEOUT,
	ClientErrorCode.UNREACHABLE,
	ApiErrorCode.IdempotencyRequestInProgress,
]);

const createIdempotencyKey = (): string => crypto.randomUUID();

export function idempotencyHeaders(key = createIdempotencyKey()) {
	return { [IDEMPOTENCY_KEY_HEADER]: key };
}

type IdempotencyHeaders = ReturnType<typeof idempotencyHeaders>;

function isAmbiguousFailure(error: unknown): boolean {
	return (
		error instanceof SnapflowError &&
		(AMBIGUOUS_FAILURE_CODES.has(error.code) ||
			AMBIGUOUS_FAILURE_STATUSES.has(error.status))
	);
}

export class IdempotentSubmission {
	#key = createIdempotencyKey();
	#fingerprint: string | null = null;

	async send<T>(
		request: unknown,
		call: (headers: IdempotencyHeaders) => Promise<T>
	): Promise<T> {
		const fingerprint = JSON.stringify(request);
		if (fingerprint !== this.#fingerprint) {
			this.#key = createIdempotencyKey();
			this.#fingerprint = fingerprint;
		}
		try {
			const result = await call(idempotencyHeaders(this.#key));
			this.reset();
			return result;
		} catch (error) {
			if (!isAmbiguousFailure(error)) this.reset();
			throw error;
		}
	}

	reset(): void {
		this.#fingerprint = null;
	}
}

export function ifMatchHeaders(version: number) {
	return { [IF_MATCH_HEADER]: `"${version}"` };
}

function fetchWithin(timeoutMilliseconds: number): Fetcher {
	return (input, init) => {
		const request = new Request(input, init);
		return fetch(request, {
			signal: AbortSignal.any([
				request.signal,
				AbortSignal.timeout(timeoutMilliseconds),
			]),
		});
	};
}

export const fetchWithTimeout = fetchWithin(REQUEST_TIMEOUT_MILLISECONDS);

export const stateChangeFetch = withSecondFactorStepUp(
	createRetryingFetch(fetchWithin(STATE_CHANGE_TIMEOUT_MILLISECONDS))
);

export const singleAttemptFetch = withSecondFactorStepUp(
	fetchWithin(STATE_CHANGE_TIMEOUT_MILLISECONDS)
);

export const rolloutFetch = withSecondFactorStepUp(
	createRetryingFetch(fetchWithin(ROLLOUT_TIMEOUT_MILLISECONDS))
);

export const downloadFetch = withSecondFactorStepUp(
	createRetryingFetch(fetchUntilStalled)
);

export function toSnapflowError(
	error: unknown,
	response: Response | undefined,
	retryableStatus: (status: number | undefined) => boolean = () => false
): SnapflowError {
	const normalized = SnapflowError.fromUnknown(error);
	return new SnapflowError(normalized.message, {
		cause: error,
		code: normalized.code,
		details: normalized.details,
		retryable: normalized.retryable || retryableStatus(response?.status),
		status: response?.status ?? null,
	});
}

function isApiUnreachable(
	error: unknown,
	response: Response | undefined
): boolean {
	if (response === undefined) return error instanceof TypeError;
	return GATEWAY_FAILURE_STATUSES.has(response.status);
}

export function configureApiClient(onSessionRejected: () => void): void {
	client.setConfig({
		baseUrl: API_BASE_PATH,
		credentials: 'include',
		fetch: withSecondFactorStepUp(createRetryingFetch(fetchWithTimeout)),
	});
	client.interceptors.request.use((request) => {
		const organizationId = activeOrganizationContext();
		if (organizationId) {
			request.headers.set(ORGANIZATION_CONTEXT_HEADER, organizationId);
		}
		return request;
	});
	client.interceptors.error.use((error, response) => {
		const snapflowError = isApiUnreachable(error, response)
			? SnapflowError.unreachable({
					cause: error,
					status: response?.status ?? null,
				})
			: toSnapflowError(error, response, isRetryableStatus);
		if (
			response?.status === HttpStatus.UNAUTHORIZED ||
			isOrganizationContextChanged(snapflowError)
		) {
			onSessionRejected();
		}
		reauthentication.requestIfNotFresh(snapflowError);
		return snapflowError;
	});
}
