/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Sandbox } from '@snapflow/api-client';
import {
	type Client,
	createClient,
	createConfig,
} from '@snapflow/toolbox-api-client/client';
import type { Fetcher } from '#lib/api/admin/mfa-fetch.ts';
import { toSnapflowError } from '#lib/api/client/api-client.ts';
import {
	HttpStatus,
	isRetryableStatus,
} from '#lib/api/errors/error-catalog.ts';
import {
	SnapflowError,
	TIMEOUT_ERROR_NAME,
} from '#lib/api/errors/snapflow-error.ts';

const TOOLBOX_QUERY_MAXIMUM_RETRIES = 3;
const TOOLBOX_STALL_MILLISECONDS = 60_000;
const TOOLBOX_STALL_MESSAGE = 'The sandbox stopped sending data.';
const REPLAYABLE_METHODS: ReadonlySet<string> = new Set(['GET', 'HEAD']);

export interface SandboxToolboxClient {
	client: Client;
	sandboxId: string;
	renewAccess: () => Promise<void>;
	ensureAccess: () => Promise<void>;
}

export interface SandboxToolboxClientArgs {
	enabled: boolean;
	sandbox: Sandbox;
}

function abortWhenStalled(
	response: Response,
	controller: AbortController
): Response {
	if (!response.body) return response;
	const abort = () =>
		controller.abort(
			new DOMException(TOOLBOX_STALL_MESSAGE, TIMEOUT_ERROR_NAME)
		);
	let stall = setTimeout(abort, TOOLBOX_STALL_MILLISECONDS);
	const body = response.body.pipeThrough(
		new TransformStream<Uint8Array, Uint8Array>({
			transform(chunk, stream) {
				clearTimeout(stall);
				stall = setTimeout(abort, TOOLBOX_STALL_MILLISECONDS);
				stream.enqueue(chunk);
			},
			flush() {
				clearTimeout(stall);
			},
		})
	);
	return new Response(body, response);
}

const fetchUntilStalled: Fetcher = async (input, init) => {
	const request = new Request(input, init);
	const stall = new AbortController();
	const response = await fetch(request, {
		signal: AbortSignal.any([request.signal, stall.signal]),
	});
	return abortWhenStalled(response, stall);
};

function fetchRenewingAccess(renewAccess: () => Promise<void>): Fetcher {
	return async (input, init) => {
		const request = new Request(input, init);
		if (!REPLAYABLE_METHODS.has(request.method)) {
			return fetchUntilStalled(request);
		}
		const response = await fetchUntilStalled(request.clone());
		if (response.status !== HttpStatus.UNAUTHORIZED) return response;
		await response.body?.cancel();
		await renewAccess();
		return fetchUntilStalled(request);
	};
}

export function createToolboxClient(
	origin: string,
	renewAccess: () => Promise<void>
): Client {
	const client = createClient(
		createConfig({
			baseUrl: origin,
			credentials: 'include',
			fetch: fetchRenewingAccess(renewAccess),
			throwOnError: true,
		})
	);
	client.interceptors.error.use((error, response) => {
		if (response?.status === HttpStatus.UNAUTHORIZED) void renewAccess();
		return toSnapflowError(error, response, isRetryableStatus);
	});
	return client;
}

export async function withRenewedAccess<T>(
	toolbox: SandboxToolboxClient,
	call: () => Promise<T>
): Promise<T> {
	try {
		return await call();
	} catch (error) {
		if (
			!(
				error instanceof SnapflowError &&
				error.status === HttpStatus.UNAUTHORIZED
			)
		) {
			throw error;
		}
		await toolbox.renewAccess();
		return call();
	}
}

export function shouldRetryToolboxRequest(
	failureCount: number,
	error: Error
): boolean {
	return (
		error instanceof SnapflowError &&
		error.retryable &&
		failureCount < TOOLBOX_QUERY_MAXIMUM_RETRIES
	);
}
