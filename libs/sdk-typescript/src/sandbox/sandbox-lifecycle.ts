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
	archiveSandbox,
	type CreateSandboxSnapshot,
	createSandboxSnapshot,
	deleteSandbox,
	getSandboxPrice,
	getSnapshot,
	type MoveSandbox,
	moveSandbox,
	pauseSandbox,
	recoverSandbox,
	type SandboxPrice,
	SandboxState,
	SnapshotState,
	startSandbox,
	stopSandbox,
	WhenMachineUnavailable,
} from '@snapflow/api-client';
import { SdkErrorCode } from '../errors/error-catalog.js';
import { SnapflowError } from '../errors/snapflow-error.js';
import type {
	StartSandboxOptions,
	StopSandboxOptions,
} from '../sandbox.types.js';
import type { AbortOptions } from '../utils/async.js';
import { IDEMPOTENCY_KEY_HEADER, requestSignal } from '../utils/http.js';
import {
	type IdempotentOperationOptions,
	resolveIdempotencyKey,
} from '../utils/idempotency.js';
import {
	assertNonNegativeTimeout,
	DEFAULT_SANDBOX_TIMEOUT_SECONDS,
	Deadline,
} from '../utils/timeout.js';
import { assertNonNegativeInteger } from '../utils/validation.js';
import { SandboxBase } from './sandbox-base.js';
import { waitForSandboxState } from './state-wait.js';

const DEFAULT_WHEN_MACHINE_UNAVAILABLE = WhenMachineUnavailable.Fail;

export abstract class SandboxLifecycle extends SandboxBase {
	protected abstract invalidateToolboxSession(): void;

	public async start({
		whenMachineUnavailable = DEFAULT_WHEN_MACHINE_UNAVAILABLE,
		maxHourlyPriceMicroUsd,
		timeout = DEFAULT_SANDBOX_TIMEOUT_SECONDS,
		signal,
	}: StartSandboxOptions = {}): Promise<void> {
		assertNonNegativeTimeout(timeout);
		const deadline = Deadline.after(timeout);
		const response = await startSandbox({
			client: this.client,
			path: { sandboxIdOrName: this.id },
			body: { whenMachineUnavailable, maxHourlyPriceMicroUsd },
			signal: requestSignal(timeout, signal),
		});
		this.processSandboxDto(response.data);
		await this.waitUntilStarted(deadline.remainingTimeoutSeconds(), signal);
		this.invalidateToolboxSession();
	}

	public async move(params: MoveSandbox = {}): Promise<void> {
		const response = await moveSandbox({
			client: this.client,
			path: { sandboxIdOrName: this.id },
			body: params,
		});
		this.processSandboxDto(response.data);
	}

	public async pricing(): Promise<SandboxPrice> {
		const response = await getSandboxPrice({
			client: this.client,
			path: { sandboxIdOrName: this.id },
		});
		return response.data;
	}

	public async recover(
		timeout = DEFAULT_SANDBOX_TIMEOUT_SECONDS,
		signal?: AbortSignal
	): Promise<void> {
		assertNonNegativeTimeout(timeout);
		const deadline = Deadline.after(timeout);
		const response = await recoverSandbox({
			client: this.client,
			path: { sandboxIdOrName: this.id },
			signal: requestSignal(timeout, signal),
		});
		this.processSandboxDto(response.data);
		await this.waitUntilStarted(deadline.remainingTimeoutSeconds(), signal);
		this.invalidateToolboxSession();
	}

	public async stop({
		force = false,
		gracePeriodSeconds,
		timeout = DEFAULT_SANDBOX_TIMEOUT_SECONDS +
			(gracePeriodSeconds ?? this.workload?.stopGracePeriodSeconds ?? 0),
		signal,
	}: StopSandboxOptions = {}): Promise<void> {
		assertNonNegativeTimeout(timeout);
		if (gracePeriodSeconds !== undefined) {
			assertNonNegativeInteger(gracePeriodSeconds, 'gracePeriodSeconds');
		}
		const deadline = Deadline.after(timeout);
		const response = await stopSandbox({
			client: this.client,
			path: { sandboxIdOrName: this.id },
			query: { force: force ? String(force) : undefined, gracePeriodSeconds },
			signal: requestSignal(timeout, signal),
		});
		this.processSandboxDto(response.data);
		await this.waitUntilStopped(deadline.remainingTimeoutSeconds(), signal);
	}

	public async _experimental_createSnapshot(
		name: string,
		timeout = DEFAULT_SANDBOX_TIMEOUT_SECONDS,
		options: IdempotentOperationOptions & AbortOptions = {}
	): Promise<void> {
		assertNonNegativeTimeout(timeout);
		const deadline = Deadline.after(timeout);
		const req: CreateSandboxSnapshot = { name };
		const response = await createSandboxSnapshot({
			client: this.client,
			path: { sandboxIdOrName: this.id },
			headers: {
				[IDEMPOTENCY_KEY_HEADER]: resolveIdempotencyKey(options.idempotencyKey),
			},
			body: req,
			signal: requestSignal(timeout, options.signal),
		});
		this.processSandboxDto(response.data);
		await waitForSandboxState({
			isPending: () => this.state === SandboxState.Snapshotting,
			awaitChange: (waitSeconds, signal) =>
				this.awaitStateChange(waitSeconds, signal),
			failureMessage: () =>
				this.state === SandboxState.Error ||
				this.state === SandboxState.BuildFailed
					? `Sandbox ${this.id} snapshot failed with state: ${this.state}, error reason: ${this.errorReason}`
					: undefined,
			timeoutMessage: `Sandbox ${this.id} did not finish the snapshot within ${timeout} seconds`,
			currentState: () => this.state,
			timeoutSeconds: deadline.remainingTimeoutSeconds(),
			signal: options.signal,
		});
		const { data: snapshot } = await getSnapshot({
			client: this.client,
			path: { id: name },
			signal: requestSignal(deadline.remainingTimeoutSeconds(), options.signal),
		});
		if (snapshot.state === SnapshotState.Error) {
			throw new SnapflowError(
				`Snapshot ${name} of sandbox ${this.id} failed: ${snapshot.errorReason ?? snapshot.state}`,
				undefined,
				undefined,
				SdkErrorCode.SNAPSHOT_FAILED
			);
		}
	}

	public async pause(
		timeout = DEFAULT_SANDBOX_TIMEOUT_SECONDS,
		signal?: AbortSignal
	): Promise<void> {
		assertNonNegativeTimeout(timeout);
		const deadline = Deadline.after(timeout);
		const response = await pauseSandbox({
			client: this.client,
			path: { sandboxIdOrName: this.id },
			signal: requestSignal(timeout, signal),
		});
		this.processSandboxDto(response.data);
		await waitForSandboxState({
			isPending: () => this.state === SandboxState.Pausing,
			awaitChange: (waitSeconds, signal) =>
				this.awaitStateChange(waitSeconds, signal),
			failureMessage: () =>
				this.state === SandboxState.Error
					? `Sandbox ${this.id} pause failed with state: ${this.state}, error reason: ${this.errorReason}`
					: undefined,
			timeoutMessage: `Sandbox ${this.id} did not pause within ${timeout} seconds`,
			currentState: () => this.state,
			timeoutSeconds: deadline.remainingTimeoutSeconds(),
			signal,
		});
	}

	public async delete(
		timeout = DEFAULT_SANDBOX_TIMEOUT_SECONDS,
		signal?: AbortSignal
	): Promise<void> {
		const response = await deleteSandbox({
			client: this.client,
			path: { sandboxIdOrName: this.id },
			signal: requestSignal(timeout, signal),
		});
		this.processSandboxDto(response.data);
	}

	public async waitUntilStarted(
		timeout = DEFAULT_SANDBOX_TIMEOUT_SECONDS,
		signal?: AbortSignal
	): Promise<void> {
		assertNonNegativeTimeout(timeout);
		await waitForSandboxState({
			isPending: () => this.state !== SandboxState.Started,
			awaitChange: (waitSeconds, requestSignal) =>
				this.awaitStateChange(waitSeconds, requestSignal),
			failureMessage: () => {
				if (
					this.state === SandboxState.Error ||
					this.state === SandboxState.BuildFailed ||
					this.state === SandboxState.Destroyed
				) {
					return `Sandbox ${this.id} failed to start with status: ${this.state}, error reason: ${this.errorReason}`;
				}
				if (this.state === SandboxState.MachineUnavailable) {
					return this.machineUnavailableMessage();
				}
				return this.state === SandboxState.Stopped && this.termination
					? `Sandbox ${this.id} stopped while starting: ${this.termination.reason}${this.termination.message ? ` (${this.termination.message})` : ''}. Start it again with sandbox.start().`
					: undefined;
			},
			timeoutMessage: `Sandbox ${this.id} did not start within ${timeout} seconds`,
			currentState: () => this.state,
			timeoutSeconds: timeout,
			signal,
		});
	}

	public async waitUntilStopped(
		timeout = DEFAULT_SANDBOX_TIMEOUT_SECONDS,
		signal?: AbortSignal
	) {
		assertNonNegativeTimeout(timeout);
		await waitForSandboxState({
			isPending: () =>
				this.state !== SandboxState.Stopped &&
				this.state !== SandboxState.Destroyed,
			awaitChange: (waitSeconds, signal) =>
				this.awaitStateChangeSafe(waitSeconds, signal),
			failureMessage: () => {
				if (this.state === SandboxState.MachineUnavailable) {
					return this.machineUnavailableMessage();
				}
				return this.state === SandboxState.Error
					? `Sandbox failed to stop with status: ${this.state}, error reason: ${this.errorReason}`
					: undefined;
			},
			timeoutMessage: `Sandbox ${this.id} did not stop within ${timeout} seconds`,
			currentState: () => this.state,
			timeoutSeconds: timeout,
			signal,
		});
	}

	private machineUnavailableMessage(): string {
		return `Sandbox ${this.id} is unavailable because the machine running it stopped responding. It resumes if the machine comes back; delete it with sandbox.delete() and create another to continue now.`;
	}

	public async archive(): Promise<void> {
		const response = await archiveSandbox({
			client: this.client,
			path: { sandboxIdOrName: this.id },
		});
		this.processSandboxDto(response.data);
	}
}
