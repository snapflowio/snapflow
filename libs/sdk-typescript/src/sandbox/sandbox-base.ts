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
	type GetSandboxBuildLogsData,
	type GetSandboxData,
	type GetSandboxLogsData,
	type GetSandboxMetricsData,
	getBillingSandboxUsage,
	getSandbox,
	getSandboxBillingSummary,
	getSandboxBuildLogs,
	getSandboxLogs,
	getSandboxMetrics,
	getSandboxPrice,
	type ResizeSandbox,
	replaceLabels,
	resizeSandbox,
	setAutoArchiveInterval,
	setAutoDeleteInterval,
	setAutostopInterval,
	type UpdateSandboxNetworkSettings,
	updateLastActivity,
	updateNetworkSettings,
	WorkloadState,
} from '@snapflow/api-client';
import type { QueryOf, RequestOptions } from '../core/api-resource';
import { NamedHandle } from '../core/scope';
import { SnapflowValidationError } from '../errors/snapflow-error';
import { requestSignal } from '../utils/http';
import {
	assertNonNegativeTimeout,
	DEFAULT_SANDBOX_TIMEOUT_SECONDS,
	Deadline,
} from '../utils/timeout';
import { assertNonNegativeInteger } from '../utils/validation';
import {
	FAILED_STATES,
	type SandboxInfo,
	SandboxObservation,
	type WaitOptions,
} from './sandbox-observation';

export abstract class SandboxBase extends NamedHandle {
	protected observe(info: SandboxInfo): SandboxObservation {
		return new SandboxObservation(this.context, info);
	}

	async get(query: QueryOf<GetSandboxData> = {}, options?: RequestOptions) {
		return this.request(
			getSandbox,
			{ path: { sandboxIdOrName: await this.scopeId(options) }, query },
			options
		);
	}

	async setLabels(labels: Record<string, string>, options?: RequestOptions) {
		return this.request(
			replaceLabels,
			{
				path: { sandboxIdOrName: await this.scopeId(options) },
				body: { labels },
			},
			options
		);
	}

	async setAutoStopInterval(minutes: number, options?: RequestOptions) {
		assertNonNegativeInteger(minutes, 'autoStopInterval');
		return this.request(
			setAutostopInterval,
			{
				path: {
					sandboxIdOrName: await this.scopeId(options),
					interval: minutes,
				},
			},
			options
		);
	}

	async setAutoArchiveInterval(minutes: number, options?: RequestOptions) {
		assertNonNegativeInteger(minutes, 'autoArchiveInterval');
		return this.request(
			setAutoArchiveInterval,
			{
				path: {
					sandboxIdOrName: await this.scopeId(options),
					interval: minutes,
				},
			},
			options
		);
	}

	async setAutoDeleteInterval(minutes: number, options?: RequestOptions) {
		return this.request(
			setAutoDeleteInterval,
			{
				path: {
					sandboxIdOrName: await this.scopeId(options),
					interval: minutes,
				},
			},
			options
		);
	}

	async updateNetworkSettings(
		settings: UpdateSandboxNetworkSettings,
		options?: RequestOptions
	) {
		return this.request(
			updateNetworkSettings,
			{
				path: { sandboxIdOrName: await this.scopeId(options) },
				body: settings,
			},
			options
		);
	}

	async resize(
		resources: ResizeSandbox,
		{ timeout = DEFAULT_SANDBOX_TIMEOUT_SECONDS, signal }: WaitOptions = {}
	): Promise<SandboxInfo> {
		assertNonNegativeTimeout(timeout);
		if ('gpu' in resources || 'gpuType' in resources) {
			throw new SnapflowValidationError(
				'Resize cannot change gpu or gpuType; create a new sandbox to change the GPU'
			);
		}
		const deadline = Deadline.after(timeout);
		const resized = await this.request(
			resizeSandbox,
			{
				path: { sandboxIdOrName: await this.scopeId({ timeout, signal }) },
				body: resources,
			},
			{ signal: requestSignal(timeout, signal) }
		);
		return this.observe(resized).transition({
			pendingState: WorkloadState.Resizing,
			failure: ({ id, state, errorReason }) =>
				state !== undefined && FAILED_STATES.has(state)
					? `Sandbox ${id} resize failed with state ${state}: ${errorReason}`
					: undefined,
			timeoutMessage: `Sandbox ${resized.id} did not finish resizing within ${timeout} seconds`,
			timeoutSeconds: deadline.remainingTimeoutSeconds(),
			signal,
		});
	}

	async logs(
		query: QueryOf<GetSandboxLogsData> = {},
		options?: RequestOptions
	) {
		return this.request(
			getSandboxLogs,
			{ path: { sandboxIdOrName: await this.scopeId(options) }, query },
			options
		);
	}

	async buildLogs(
		query: QueryOf<GetSandboxBuildLogsData> = {},
		options?: RequestOptions
	) {
		return this.request(
			getSandboxBuildLogs,
			{ path: { sandboxIdOrName: await this.scopeId(options) }, query },
			options
		);
	}

	async metrics(
		query: QueryOf<GetSandboxMetricsData> = {},
		options?: RequestOptions
	) {
		return this.request(
			getSandboxMetrics,
			{ path: { sandboxIdOrName: await this.scopeId(options) }, query },
			options
		);
	}

	async pricing(options?: RequestOptions) {
		return this.request(
			getSandboxPrice,
			{ path: { sandboxIdOrName: await this.scopeId(options) } },
			options
		);
	}

	async usage(options?: RequestOptions) {
		return this.request(
			getBillingSandboxUsage,
			{ path: { sandboxId: await this.scopeId(options) } },
			options
		);
	}

	async billingSummary(options?: RequestOptions) {
		return this.request(
			getSandboxBillingSummary,
			{ path: { sandboxId: await this.scopeId(options) } },
			options
		);
	}

	async refreshActivity(options?: RequestOptions) {
		return this.request(
			updateLastActivity,
			{ path: { sandboxId: await this.scopeId(options) } },
			options
		);
	}
}
