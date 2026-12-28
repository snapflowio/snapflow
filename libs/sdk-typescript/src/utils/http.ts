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

import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import { assertNonNegativeTimeout, toMilliseconds } from './timeout';

const IF_MATCH_HEADER = 'If-Match';
export const RETRY_AFTER_HEADER = 'retry-after';

export const globalFetch: typeof fetch = (input, init) =>
	globalThis.fetch(input, init);

export type ResponseBody<TResponses> = TResponses[keyof TResponses];

export function ifMatchHeaders(resourceVersion: number) {
	return { [IF_MATCH_HEADER]: `"${resourceVersion}"` };
}

export function requestSignal(
	timeoutSeconds?: number,
	...callerSignals: (AbortSignal | undefined)[]
): AbortSignal | undefined {
	if (timeoutSeconds !== undefined) {
		assertNonNegativeTimeout(timeoutSeconds);
	}
	const signals = [
		...(timeoutSeconds
			? [AbortSignal.timeout(toMilliseconds(timeoutSeconds))]
			: []),
		...callerSignals.filter((signal) => signal !== undefined),
	];
	if (signals.length === 0) {
		return undefined;
	}
	return signals.length === 1 ? signals[0] : AbortSignal.any(signals);
}

export function retryAfterMilliseconds(
	headers: Pick<Headers, 'get'>
): number | undefined {
	const value = headers.get(RETRY_AFTER_HEADER);
	if (value === null) {
		return undefined;
	}
	const seconds = Number(value);
	if (Number.isFinite(seconds) && seconds >= 0) {
		return seconds * MILLISECONDS_PER_SECOND;
	}
	const date = Date.parse(value);
	return Number.isFinite(date) ? Math.max(date - Date.now(), 0) : undefined;
}

export function retryDelayMilliseconds(
	headers: Pick<Headers, 'get'>,
	fallbackMilliseconds: number,
	maximumMilliseconds: number
): number {
	return Math.min(
		retryAfterMilliseconds(headers) ?? fallbackMilliseconds,
		maximumMilliseconds
	);
}
