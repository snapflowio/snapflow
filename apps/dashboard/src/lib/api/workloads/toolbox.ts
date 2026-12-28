/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type Client,
	createClient,
	createConfig,
} from '@snapflow/toolbox-api-client/client';
import type { Fetcher } from '#lib/api/auth/second-factor-fetch.ts';
import { toSnapflowError } from '#lib/api/client/api-client.ts';
import {
	fetchUntilAnswerStalls,
	fetchUntilStalled,
} from '#lib/api/client/stall-fetch.ts';
import {
	HttpStatus,
	isRetryableStatus,
} from '#lib/api/errors/error-catalog.ts';
import { SnapflowError } from '#lib/api/errors/snapflow-error.ts';

const TOOLBOX_QUERY_MAXIMUM_RETRIES = 3;
const REPLAYABLE_METHODS: ReadonlySet<string> = new Set(['GET', 'HEAD']);

export interface ToolboxClient {
	client: Client;
	scope: string;
	renewAccess: () => Promise<void>;
	ensureAccess: () => Promise<void>;
}

function fetchRenewingAccess(renewAccess: () => Promise<void>): Fetcher {
	return async (input, init) => {
		const request = new Request(input, init);
		if (!REPLAYABLE_METHODS.has(request.method)) {
			return fetchUntilAnswerStalls(request);
		}
		const response = await fetchUntilStalled(request.clone());
		if (response.status !== HttpStatus.UNAUTHORIZED) return response;
		await response.body?.cancel();
		await renewAccess();
		return fetchUntilStalled(request);
	};
}

function containerQuerySerializer(container: string) {
	return (query: Readonly<Record<string, unknown>>): string => {
		const params = new URLSearchParams({ container });
		for (const [name, value] of Object.entries(query)) {
			if (value !== undefined && value !== null)
				params.set(name, String(value));
		}
		return params.toString();
	};
}

export function createToolboxClient(
	origin: string,
	renewAccess: () => Promise<void>,
	container: string | null
): Client {
	const client = createClient(
		createConfig({
			baseUrl: origin,
			credentials: 'include',
			fetch: fetchRenewingAccess(renewAccess),
			...(container !== null && {
				querySerializer: containerQuerySerializer(container),
			}),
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
	toolbox: ToolboxClient,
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
