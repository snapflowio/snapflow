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
	deleteSandbox,
	type MoveSandbox,
	moveSandbox,
	pauseSandbox,
	type RecoverSandboxData,
	recoverSandbox,
	type SetSandboxEnvironment,
	setSandboxEnvironment,
	startSandbox,
	stopSandbox,
	WhenMachineUnavailable,
	WorkloadState,
} from '@snapflow/api-client';
import type { QueryOf, RequestOptions } from '../core/api-resource';
import { requestSignal } from '../utils/http';
import {
	assertNonNegativeTimeout,
	DEFAULT_SANDBOX_TIMEOUT_SECONDS,
	Deadline,
} from '../utils/timeout';
import { assertNonNegativeInteger } from '../utils/validation';
import { SandboxBase } from './sandbox-base';
import type { SandboxInfo, WaitOptions } from './sandbox-observation';
import type { StartSandboxOptions, StopSandboxOptions } from './sandbox-params';

export abstract class SandboxLifecycle extends SandboxBase {
	protected deleted = false;

	protected abstract invalidateToolboxSession(): void;

	async start({
		whenMachineUnavailable = WhenMachineUnavailable.Fail,
		maxHourlyPriceMicroUsd,
		timeout = DEFAULT_SANDBOX_TIMEOUT_SECONDS,
		signal,
	}: StartSandboxOptions = {}): Promise<SandboxInfo> {
		assertNonNegativeTimeout(timeout);
		const deadline = Deadline.after(timeout);
		const started = await this.observe(
			await this.request(
				startSandbox,
				{
					path: { sandboxIdOrName: await this.scopeId({ timeout, signal }) },
					body: { whenMachineUnavailable, maxHourlyPriceMicroUsd },
				},
				{ signal: requestSignal(timeout, signal) }
			)
		).untilStarted({ timeout: deadline.remainingTimeoutSeconds(), signal });
		this.invalidateToolboxSession();
		return started;
	}

	async stop({
		force = false,
		gracePeriodSeconds,
		timeout = DEFAULT_SANDBOX_TIMEOUT_SECONDS + (gracePeriodSeconds ?? 0),
		signal,
	}: StopSandboxOptions = {}): Promise<SandboxInfo> {
		assertNonNegativeTimeout(timeout);
		if (gracePeriodSeconds !== undefined) {
			assertNonNegativeInteger(gracePeriodSeconds, 'gracePeriodSeconds');
		}
		const deadline = Deadline.after(timeout);
		return this.observe(
			await this.request(
				stopSandbox,
				{
					path: { sandboxIdOrName: await this.scopeId({ timeout, signal }) },
					query: {
						force: force ? String(force) : undefined,
						gracePeriodSeconds,
					},
				},
				{ signal: requestSignal(timeout, signal) }
			)
		).untilStopped({ timeout: deadline.remainingTimeoutSeconds(), signal });
	}

	async pause({
		timeout = DEFAULT_SANDBOX_TIMEOUT_SECONDS,
		signal,
	}: WaitOptions = {}): Promise<SandboxInfo> {
		assertNonNegativeTimeout(timeout);
		const deadline = Deadline.after(timeout);
		const pausing = await this.request(
			pauseSandbox,
			{ path: { sandboxIdOrName: await this.scopeId({ timeout, signal }) } },
			{ signal: requestSignal(timeout, signal) }
		);
		return this.observe(pausing).transition({
			pendingState: WorkloadState.Pausing,
			failure: ({ id, state, errorReason }) =>
				state === WorkloadState.Error
					? `Sandbox ${id} failed to pause: ${errorReason}`
					: undefined,
			timeoutMessage: `Sandbox ${pausing.id} did not pause within ${timeout} seconds`,
			timeoutSeconds: deadline.remainingTimeoutSeconds(),
			signal,
		});
	}

	async recover(
		query: QueryOf<RecoverSandboxData> = {},
		{ timeout = DEFAULT_SANDBOX_TIMEOUT_SECONDS, signal }: WaitOptions = {}
	): Promise<SandboxInfo> {
		assertNonNegativeTimeout(timeout);
		const deadline = Deadline.after(timeout);
		const recovering = await this.request(
			recoverSandbox,
			{
				path: { sandboxIdOrName: await this.scopeId({ timeout, signal }) },
				query,
			},
			{ signal: requestSignal(timeout, signal) }
		);
		const observation = this.observe(recovering);
		const wait = { timeout: deadline.remainingTimeoutSeconds(), signal };
		if (query.skipStart) return observation.untilStopped(wait);
		const started = await observation.untilStarted(wait);
		this.invalidateToolboxSession();
		return started;
	}

	async archive(options?: RequestOptions) {
		return this.request(
			archiveSandbox,
			{ path: { sandboxIdOrName: await this.scopeId(options) } },
			options
		);
	}

	async delete(options?: RequestOptions) {
		const deleting = await this.request(
			deleteSandbox,
			{ path: { sandboxIdOrName: await this.scopeId(options) } },
			options
		);
		this.deleted = true;
		return deleting;
	}

	async move(body: MoveSandbox = {}, options?: RequestOptions) {
		return this.request(
			moveSandbox,
			{ path: { sandboxIdOrName: await this.scopeId(options) }, body },
			options
		);
	}

	async setEnvironment(body: SetSandboxEnvironment, options?: RequestOptions) {
		return this.request(
			setSandboxEnvironment,
			{ path: { sandboxIdOrName: await this.scopeId(options) }, body },
			options
		);
	}

	async waitUntilStarted(options: WaitOptions = {}): Promise<SandboxInfo> {
		return this.observe(
			await this.get({}, { signal: options.signal })
		).untilStarted(options);
	}

	async waitUntilStopped(options: WaitOptions = {}): Promise<SandboxInfo> {
		return this.observe(
			await this.get({}, { signal: options.signal })
		).untilStopped(options);
	}
}
