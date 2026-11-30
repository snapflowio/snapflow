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

import { toMilliseconds } from './timeout.js';

const IF_MATCH_HEADER = 'If-Match';

export type ResponseBody<TResponses> = TResponses[keyof TResponses];

export function ifMatchHeaders(resourceVersion: number) {
	return { [IF_MATCH_HEADER]: `"${resourceVersion}"` };
}

export function requestSignal(
	timeoutSeconds?: number,
	signal?: AbortSignal
): AbortSignal | undefined {
	const signals = [
		...(timeoutSeconds
			? [AbortSignal.timeout(toMilliseconds(timeoutSeconds))]
			: []),
		...(signal ? [signal] : []),
	];
	if (signals.length === 0) {
		return undefined;
	}
	return signals.length === 1 ? signals[0] : AbortSignal.any(signals);
}
