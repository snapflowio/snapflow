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
	awaitSandboxStateChange,
	type Sandbox as SandboxDto,
	type SandboxListItem,
	WorkloadDesiredState,
	WorkloadState,
} from '@snapflow/api-client';
import { type ApiContext, sendRequest } from '../core/api-resource';
import { SnapflowNotFoundError } from '../errors/snapflow-error';
import {
	assertNonNegativeTimeout,
	DEFAULT_SANDBOX_TIMEOUT_SECONDS,
} from '../utils/timeout';
import { waitForSandboxState } from './state-wait';

export type SandboxInfo = SandboxDto | SandboxListItem;

export interface WaitOptions {
	timeout?: number;
	signal?: AbortSignal;
}

export const FAILED_STATES: ReadonlySet<WorkloadState> = new Set([
	WorkloadState.Error,
	WorkloadState.BuildFailed,
]);

const START_ORIGIN_STATES: ReadonlySet<WorkloadState> = new Set([
	WorkloadState.Stopped,
	WorkloadState.Archived,
	WorkloadState.Paused,
]);

const STOPPED_STATES: ReadonlySet<WorkloadState> = new Set([
	WorkloadState.Stopped,
	WorkloadState.Archiving,
	WorkloadState.Archived,
	WorkloadState.Destroyed,
]);

export interface TransitionWait {
	pendingState: WorkloadState;
	failure: (info: SandboxInfo) => string | undefined;
	timeoutMessage: string;
	timeoutSeconds: number;
	signal?: AbortSignal;
}

export class SandboxObservation {
	constructor(
		private readonly context: ApiContext,
		private current: SandboxInfo
	) {}

	get info(): SandboxInfo {
		return this.current;
	}

	private async awaitChange(
		waitSeconds: number,
		signal?: AbortSignal
	): Promise<void> {
		try {
			this.current = await sendRequest(
				this.context,
				awaitSandboxStateChange,
				{
					path: { sandboxIdOrName: this.current.id },
					query: {
						observedState: this.current.state ?? WorkloadState.Unknown,
						waitSeconds,
					},
				},
				{ signal }
			);
		} catch (error) {
			if (!(error instanceof SnapflowNotFoundError)) throw error;
			this.current = { ...this.current, state: WorkloadState.Destroyed };
		}
	}

	private async waitFor(
		isPending: () => boolean,
		failureMessage: () => string | undefined,
		timeoutMessage: string,
		timeoutSeconds: number,
		signal?: AbortSignal
	): Promise<SandboxInfo> {
		await waitForSandboxState({
			isPending,
			awaitChange: (waitSeconds, waitSignal) =>
				this.awaitChange(waitSeconds, waitSignal),
			failureMessage,
			timeoutMessage,
			currentState: () => this.current.state,
			timeoutSeconds,
			signal,
		});
		return this.current;
	}

	transition({
		pendingState,
		failure,
		timeoutMessage,
		timeoutSeconds,
		signal,
	}: TransitionWait): Promise<SandboxInfo> {
		return this.waitFor(
			() => this.current.state === pendingState,
			() => failure(this.current),
			timeoutMessage,
			timeoutSeconds,
			signal
		);
	}

	untilStarted({
		timeout = DEFAULT_SANDBOX_TIMEOUT_SECONDS,
		signal,
	}: WaitOptions = {}): Promise<SandboxInfo> {
		assertNonNegativeTimeout(timeout);
		return this.waitFor(
			() => this.current.state !== WorkloadState.Started,
			() => this.startFailure(),
			`Sandbox ${this.current.id} did not start within ${timeout} seconds`,
			timeout,
			signal
		);
	}

	untilStopped({
		timeout = DEFAULT_SANDBOX_TIMEOUT_SECONDS,
		signal,
	}: WaitOptions = {}): Promise<SandboxInfo> {
		assertNonNegativeTimeout(timeout);
		return this.waitFor(
			() =>
				this.current.state === undefined ||
				!STOPPED_STATES.has(this.current.state),
			() => this.stopFailure(),
			`Sandbox ${this.current.id} did not stop within ${timeout} seconds`,
			timeout,
			signal
		);
	}

	private stopFailure(): string | undefined {
		if (this.current.state === WorkloadState.MachineUnavailable) {
			return this.machineUnavailableMessage();
		}
		return this.current.state === WorkloadState.Error
			? `Sandbox ${this.current.id} failed to stop: ${this.current.errorReason}`
			: undefined;
	}

	private startFailure(): string | undefined {
		const { state } = this.current;
		if (state === undefined) return undefined;
		if (this.current.desiredState === WorkloadDesiredState.Destroyed) {
			return `Sandbox ${this.current.id} was deleted before it started.`;
		}
		if (FAILED_STATES.has(state)) {
			return `Sandbox ${this.current.id} failed to start with state ${state}: ${this.current.errorReason ?? 'no reason was reported'}`;
		}
		if (state === WorkloadState.MachineUnavailable) {
			return this.machineUnavailableMessage();
		}
		if (
			START_ORIGIN_STATES.has(state) &&
			this.current.desiredState !== WorkloadDesiredState.Started
		) {
			return this.startWithdrawnMessage(state);
		}
		return undefined;
	}

	private startWithdrawnMessage(state: WorkloadState): string {
		const { termination, errorReason } = this.current;
		const cause = termination
			? `${termination.reason}${termination.message ? ` (${termination.message})` : ''}`
			: (errorReason ??
				'no machine was free for it, or its organization needs more funds');
		return `Sandbox ${this.current.id} did not start and is ${state}: ${cause}. Start it again with sandbox.start().`;
	}

	private machineUnavailableMessage(): string {
		return `Sandbox ${this.current.id} is unavailable because the machine running it stopped responding. It resumes if the machine comes back; delete it with sandbox.delete() and create another to continue now.`;
	}
}
