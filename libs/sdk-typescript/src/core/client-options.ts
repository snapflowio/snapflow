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

import { type Client, createClient } from '@snapflow/api-client/client';
import { version } from '../../package.json' with { type: 'json' };
import { SdkErrorCode } from '../errors/error-catalog';
import { toSnapflowError } from '../errors/error-mapping';
import { SnapflowConfigurationError } from '../errors/snapflow-error';
import { globalFetch } from '../utils/http';
import { RUNTIME, Runtime, readEnvironmentVariable } from '../utils/runtime';
import { assertNonNegativeTimeout } from '../utils/timeout';
import type { ApiContext } from './api-resource';
import { createRetryingFetch, DEFAULT_MAX_RETRIES } from './retrying-fetch';

export const SDK_VERSION = version;
export const SDK_VERSION_HEADER = 'X-Snapflow-SDK-Version';
export const DEFAULT_API_URL = 'https://snapflow.io/api';
export const DEFAULT_REQUEST_TIMEOUT_SECONDS = 60;
export const API_KEY_VARIABLE = 'SNAPFLOW_API_KEY';
export const API_URL_VARIABLE = 'SNAPFLOW_API_URL';

const SDK_SOURCE_LABEL = 'sdk-typescript';
const SOURCE_HEADER = 'X-Snapflow-Source';
const MISSING_API_KEY_MESSAGE = `No Snapflow API key found: set the ${API_KEY_VARIABLE} environment variable or pass { apiKey } to new Snapflow()`;
const MISSING_BROWSER_API_KEY_MESSAGE =
	'No Snapflow API key found: browsers do not read environment variables, so pass { apiKey } to new Snapflow()';

export interface ClientOptions {
	apiKey?: string;
	apiUrl?: string;
	timeout?: number;
	maxRetries?: number;
	fetch?: typeof fetch;
}

function environmentValue(name: string): string | undefined {
	return RUNTIME === Runtime.BROWSER
		? undefined
		: readEnvironmentVariable(name);
}

function resolveApiKey(apiKey: string | undefined): string {
	const resolved = apiKey || environmentValue(API_KEY_VARIABLE);
	if (!resolved) {
		throw new SnapflowConfigurationError(
			RUNTIME === Runtime.BROWSER
				? MISSING_BROWSER_API_KEY_MESSAGE
				: MISSING_API_KEY_MESSAGE,
			{ code: SdkErrorCode.CONFIGURATION_MISSING }
		);
	}
	return resolved;
}

function resolveApiUrl(apiUrl: string | undefined): string {
	const resolved =
		apiUrl || environmentValue(API_URL_VARIABLE) || DEFAULT_API_URL;
	if (!URL.canParse(resolved)) {
		throw new SnapflowConfigurationError(
			`The Snapflow API URL "${resolved}" is not an absolute URL`,
			{ code: SdkErrorCode.CONFIGURATION_INVALID }
		);
	}
	return resolved;
}

function resolveMaxRetries(maxRetries = DEFAULT_MAX_RETRIES): number {
	if (!Number.isInteger(maxRetries) || maxRetries < 0) {
		throw new SnapflowConfigurationError(
			`maxRetries must be a non-negative integer, got ${maxRetries}`,
			{ code: SdkErrorCode.CONFIGURATION_INVALID }
		);
	}
	return maxRetries;
}

export function createApiContext(options: ClientOptions = {}): ApiContext {
	const apiKey = resolveApiKey(options.apiKey);
	const timeout = options.timeout ?? DEFAULT_REQUEST_TIMEOUT_SECONDS;
	assertNonNegativeTimeout(timeout);
	const baseFetch = options.fetch ?? globalFetch;
	const retryingFetch = createRetryingFetch(
		baseFetch,
		resolveMaxRetries(options.maxRetries)
	);
	const client: Client = createClient({
		baseUrl: resolveApiUrl(options.apiUrl),
		fetch: retryingFetch,
		throwOnError: true,
		headers: {
			Authorization: `Bearer ${apiKey}`,
			[SOURCE_HEADER]: SDK_SOURCE_LABEL,
			[SDK_VERSION_HEADER]: SDK_VERSION,
			'User-Agent': `${SDK_SOURCE_LABEL}/${SDK_VERSION}`,
		},
	});
	client.interceptors.error.use(toSnapflowError);
	return { client, timeout, fetch: retryingFetch, baseFetch };
}
