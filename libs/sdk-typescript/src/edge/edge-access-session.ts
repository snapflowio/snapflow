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
	createProtectedAccessGrant,
	requestSystemExposure,
	type SystemExposureService,
} from '@snapflow/api-client';
import { SECONDS_PER_MINUTE } from '@snapflow/schemas/common/constants/time.constants';
import {
	EDGE_ERROR_HEADER,
	EdgeErrorCode,
} from '@snapflow/schemas/networking/constants/edge-error.constants';
import {
	type ApiContext,
	idempotencyHeaders,
	sendRequest,
} from '../core/api-resource';
import { SDK_VERSION, SDK_VERSION_HEADER } from '../core/client-options';
import type { IdResolver } from '../core/scope';
import { HttpStatus } from '../errors/error-catalog';
import { SANDBOX_UNREACHABLE_MESSAGE } from '../errors/error-mapping';
import {
	createRequestSnapflowError,
	SnapflowAuthenticationError,
	SnapflowError,
	SnapflowTimeoutError,
	SnapflowValidationError,
} from '../errors/snapflow-error';
import { abortableDelay, raceAbort } from '../utils/async';
import {
	EDGE_ACCESS_MODE_HEADER,
	EDGE_ACCESS_TOKEN_HEADER,
	EDGE_ACCESS_TOKEN_MODE,
} from '../utils/edge-access';
import { retryDelayMilliseconds } from '../utils/http';

const EDGE_SESSION_DURATION_MINUTES = 60;
const EDGE_SESSION_DURATION_SECONDS =
	EDGE_SESSION_DURATION_MINUTES * SECONDS_PER_MINUTE;
const EDGE_SESSION_REFRESH_SKEW_MILLISECONDS = 5_000;
const EDGE_SESSION_REDEMPTION_TIMEOUT_MILLISECONDS = 30_000;
const EDGE_RETRY_FALLBACK_MILLISECONDS = 1_000;
const EDGE_RETRY_MAXIMUM_MILLISECONDS = 2_000;
const MINIMUM_REQUEST_TIMEOUT_MILLISECONDS = 1;
const RETRYABLE_EDGE_ERRORS: ReadonlySet<string> = new Set([
	EdgeErrorCode.NO_READY_BACKEND,
	EdgeErrorCode.TARGET_UNAVAILABLE,
	EdgeErrorCode.UPSTREAM_UNAVAILABLE,
	EdgeErrorCode.EDGE_DRAINING,
	EdgeErrorCode.CAPACITY_LIMITED,
	EdgeErrorCode.TARGET_CAPACITY,
	EdgeErrorCode.RATE_LIMITED,
]);
const SECURE_PROTOCOL = 'https:';
export const EDGE_BACKEND_ACTIVATION_TIMEOUT_MILLISECONDS = 30_000;

export interface EdgeConnection {
	baseUrl: string;
	headers: Readonly<Record<string, string>>;
}

export interface EdgeAccessSessionOptions {
	sandboxId: IdResolver;
	service: SystemExposureService;
	context: ApiContext;
	waitUntilReady?: (
		connection: EdgeConnection,
		sessionExpiresAt: number
	) => Promise<void>;
}

export class EdgeAccessSession {
	private connection?: EdgeConnection;
	private expiresAtMilliseconds = 0;
	private pendingConnection?: Promise<EdgeConnection>;

	constructor(private readonly options: EdgeAccessSessionOptions) {}

	public connect = async (signal?: AbortSignal): Promise<EdgeConnection> => {
		if (this.connection && this.hasCurrentSession()) return this.connection;
		try {
			signal?.throwIfAborted();
			if (!this.pendingConnection) {
				this.pendingConnection = this.establish().finally(() => {
					this.pendingConnection = undefined;
				});
			}
			return await raceAbort(this.pendingConnection, signal);
		} catch (error) {
			throw signal?.aborted ? createRequestSnapflowError(signal.reason) : error;
		}
	};

	public invalidate(): void {
		this.connection = undefined;
		this.expiresAtMilliseconds = 0;
	}

	private hasCurrentSession(): boolean {
		return (
			this.expiresAtMilliseconds - EDGE_SESSION_REFRESH_SKEW_MILLISECONDS >
			Date.now()
		);
	}

	private async establish(): Promise<EdgeConnection> {
		const { context, service } = this.options;
		const sandboxId = await this.options.sandboxId();
		const exposure = await sendRequest(context, requestSystemExposure, {
			path: { sandboxId, service },
			headers: idempotencyHeaders(),
			body: { durationSeconds: EDGE_SESSION_DURATION_SECONDS },
		});
		const grant = await sendRequest(context, createProtectedAccessGrant, {
			path: { sandboxId, exposureId: exposure.id },
			headers: idempotencyHeaders(),
			body: { sessionLifetimeSeconds: EDGE_SESSION_DURATION_SECONDS },
		});
		const accessUrl = this.validateAccessUrl(grant.url);
		const sessionExpiresAt = grant.sessionExpiresAt
			? Date.parse(grant.sessionExpiresAt)
			: Number.NaN;
		if (!Number.isFinite(sessionExpiresAt) || sessionExpiresAt <= Date.now()) {
			throw new SnapflowValidationError(
				`Sandbox ${service} response has an invalid Edge session expiration`
			);
		}

		const accessHeaders = await this.redeemAccessGrant(
			accessUrl,
			sessionExpiresAt
		);

		const connection: EdgeConnection = {
			baseUrl: accessUrl.origin,
			headers: {
				...accessHeaders,
				[SDK_VERSION_HEADER]: SDK_VERSION,
			},
		};
		await this.options.waitUntilReady?.(connection, sessionExpiresAt);
		this.connection = connection;
		this.expiresAtMilliseconds = sessionExpiresAt;
		return connection;
	}

	private async redeemAccessGrant(
		accessUrl: URL,
		sessionExpiresAt: number
	): Promise<Readonly<Record<string, string>>> {
		const response = await retryEdgeRequest({
			deadline: edgeDeadline(
				EDGE_SESSION_REDEMPTION_TIMEOUT_MILLISECONDS,
				sessionExpiresAt
			),
			timeoutMessage: SANDBOX_UNREACHABLE_MESSAGE,
			send: (timeout) =>
				edgeFetch(
					this.options.context.baseFetch,
					accessUrl.toString(),
					{ headers: { [EDGE_ACCESS_MODE_HEADER]: EDGE_ACCESS_TOKEN_MODE } },
					timeout
				),
		});
		return {
			[EDGE_ACCESS_TOKEN_HEADER]: await this.readAccessToken(response),
		};
	}

	private async readAccessToken(response: Response): Promise<string> {
		if (!response.ok) {
			await response.body?.cancel();
			throw this.rejectedGrant(response.status);
		}
		const redemption: unknown = await response.json();
		if (!isTokenRedemption(redemption)) {
			throw new SnapflowAuthenticationError(
				`Edge did not establish a ${this.options.service} access session`
			);
		}
		return redemption.token;
	}

	private rejectedGrant(status: number): SnapflowError {
		return new SnapflowError(
			`Edge rejected the ${this.options.service} access grant with HTTP ${status}`,
			{ status }
		);
	}

	private validateAccessUrl(value: string): URL {
		let accessUrl: URL;
		try {
			accessUrl = new URL(value);
		} catch {
			throw new SnapflowValidationError(
				`Sandbox ${this.options.service} response has an invalid Edge URL`
			);
		}
		if (accessUrl.protocol !== SECURE_PROTOCOL) {
			throw new SnapflowValidationError(
				`Sandbox ${this.options.service} Edge URL must use HTTPS`
			);
		}
		return accessUrl;
	}
}

interface EdgeRetryOptions {
	deadline: number;
	timeoutMessage: string;
	send: (timeoutMilliseconds: number) => Promise<Response>;
	signal?: AbortSignal;
}

export async function edgeFetch(
	baseFetch: typeof fetch,
	url: string,
	init: RequestInit,
	timeoutMilliseconds: number
): Promise<Response> {
	const timeoutSignal = AbortSignal.timeout(timeoutMilliseconds);
	try {
		return await baseFetch(url, {
			...init,
			signal: init.signal
				? AbortSignal.any([init.signal, timeoutSignal])
				: timeoutSignal,
		});
	} catch (error) {
		throw createRequestSnapflowError(error);
	}
}

export async function retryEdgeRequest(
	options: EdgeRetryOptions
): Promise<Response> {
	while (Date.now() < options.deadline) {
		options.signal?.throwIfAborted();
		const response = await options.send(
			Math.max(
				options.deadline - Date.now(),
				MINIMUM_REQUEST_TIMEOUT_MILLISECONDS
			)
		);
		if (!isRetryableEdgeResponse(response)) return response;
		await response.body?.cancel();
		await abortableDelay(
			Math.min(
				retryDelayMilliseconds(
					response.headers,
					EDGE_RETRY_FALLBACK_MILLISECONDS,
					EDGE_RETRY_MAXIMUM_MILLISECONDS
				),
				Math.max(options.deadline - Date.now(), 0)
			),
			options.signal
		);
	}
	throw new SnapflowTimeoutError(options.timeoutMessage);
}

export function edgeDeadline(
	timeoutMilliseconds: number,
	sessionExpiresAt: number
): number {
	return Math.min(
		Date.now() + timeoutMilliseconds,
		sessionExpiresAt - EDGE_SESSION_REFRESH_SKEW_MILLISECONDS
	);
}

function isRetryableEdgeResponse(response: Pick<Response, 'headers'>): boolean {
	const edgeError = response.headers.get(EDGE_ERROR_HEADER);
	return edgeError !== null && RETRYABLE_EDGE_ERRORS.has(edgeError);
}

export function isProtectedAccessRequired(
	response: Pick<Response, 'headers' | 'status'>
): boolean {
	return (
		response.status === HttpStatus.UNAUTHORIZED &&
		response.headers.get(EDGE_ERROR_HEADER) ===
			EdgeErrorCode.PROTECTED_ACCESS_REQUIRED
	);
}

function isTokenRedemption(value: unknown): value is { token: string } {
	return (
		typeof value === 'object' &&
		value !== null &&
		'token' in value &&
		typeof value.token === 'string' &&
		value.token !== ''
	);
}
