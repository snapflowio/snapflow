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
	SnapflowConnectionError,
	type SnapflowError,
	SnapflowRateLimitError,
	SnapflowServerError,
	SnapflowTimeoutError,
} from '../errors/snapflow-error';
import { abortableDelay } from './async';
import { Deadline } from './timeout';

const RECONNECT_INITIAL_DELAY_MILLISECONDS = 100;
const RECONNECT_MAX_DELAY_MILLISECONDS = 1000;
const RECONNECT_BACKOFF_FACTOR = 2;

export interface StateWait {
	isPending: () => boolean;
	awaitChange: (deadline: Deadline, signal?: AbortSignal) => Promise<void>;
	failure: () => SnapflowError | undefined;
	timeoutError: () => SnapflowTimeoutError;
	timeoutSeconds: number;
	signal?: AbortSignal;
}

export async function waitForState(wait: StateWait): Promise<void> {
	const deadline = Deadline.after(wait.timeoutSeconds);
	let reconnectDelay = RECONNECT_INITIAL_DELAY_MILLISECONDS;

	while (isStillPending(wait, deadline)) {
		try {
			await wait.awaitChange(deadline, deadline.signal(wait.signal));
			reconnectDelay = RECONNECT_INITIAL_DELAY_MILLISECONDS;
		} catch (error) {
			wait.signal?.throwIfAborted();
			if (deadline.isExpired()) throw wait.timeoutError();
			if (!isReconnectable(error)) throw error;
			await abortableDelay(reconnectDelay, wait.signal);
			reconnectDelay = Math.min(
				reconnectDelay * RECONNECT_BACKOFF_FACTOR,
				RECONNECT_MAX_DELAY_MILLISECONDS
			);
		}
	}
}

function isStillPending(wait: StateWait, deadline: Deadline): boolean {
	const failure = wait.failure();
	if (failure) throw failure;
	if (!wait.isPending()) return false;
	wait.signal?.throwIfAborted();
	if (deadline.isExpired()) throw wait.timeoutError();
	return true;
}

function isReconnectable(error: unknown): boolean {
	return (
		error instanceof SnapflowConnectionError ||
		error instanceof SnapflowRateLimitError ||
		error instanceof SnapflowTimeoutError ||
		error instanceof SnapflowServerError
	);
}
