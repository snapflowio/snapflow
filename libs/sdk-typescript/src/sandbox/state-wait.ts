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

import type { WorkloadState } from '@snapflow/api-client';
import { SdkErrorCode } from '../errors/error-catalog';
import {
	SnapflowError,
	SnapflowWaitTimeoutError,
} from '../errors/snapflow-error';
import { type StateWait, waitForState } from '../utils/state-wait';

const MAX_STATE_CHANGE_WAIT_SECONDS = 25;

export interface SandboxStateWait
	extends Pick<StateWait, 'isPending' | 'timeoutSeconds' | 'signal'> {
	awaitChange: (waitSeconds: number, signal?: AbortSignal) => Promise<void>;
	failureMessage: () => string | undefined;
	timeoutMessage: string;
	currentState: () => WorkloadState | undefined;
}

export async function waitForSandboxState({
	awaitChange,
	failureMessage,
	timeoutMessage,
	currentState,
	...wait
}: SandboxStateWait): Promise<void> {
	await waitForState({
		...wait,
		awaitChange: (deadline, signal) =>
			awaitChange(
				Math.ceil(
					Math.min(
						deadline.remainingSeconds() ?? MAX_STATE_CHANGE_WAIT_SECONDS,
						MAX_STATE_CHANGE_WAIT_SECONDS
					)
				),
				signal
			),
		failure: () => {
			const message = failureMessage();
			return message === undefined
				? undefined
				: new SnapflowError(message, { code: SdkErrorCode.SANDBOX_FAILED });
		},
		timeoutError: () =>
			new SnapflowWaitTimeoutError(
				timeoutMessage,
				SdkErrorCode.SANDBOX_STATE_TIMEOUT,
				currentState()
			),
	});
}
