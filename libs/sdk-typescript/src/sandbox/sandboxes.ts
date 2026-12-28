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
	createSandbox,
	listSandboxes,
	quoteSandbox,
} from '@snapflow/api-client';
import {
	ApiResource,
	idempotencyHeaders,
	type RequestOptions,
} from '../core/api-resource';
import { toResourceRequest } from '../utils/resources';
import {
	DEFAULT_SANDBOX_TIMEOUT_SECONDS,
	Deadline,
	NO_TIMEOUT_SECONDS,
} from '../utils/timeout';
import {
	prepareCreateSandboxLabels,
	resolveBuildInfo,
	toCreateSandboxRequest,
	toSandboxQuoteRequest,
	withCreateDefaults,
} from './create-sandbox-request';
import {
	forwardSandboxBuildLog,
	isImageBuildState,
	waitForImageBuild,
} from './image-build';
import { type Sandbox, startedSandbox } from './sandbox';
import type {
	CreateSandboxFromImageParams,
	CreateSandboxFromSnapshotParams,
	CreateSandboxOptions,
	CreateSandboxParams,
	ListSandboxesQuery,
	QuoteSandboxParams,
} from './sandbox-params';

export class Sandboxes extends ApiResource {
	quote(params: QuoteSandboxParams = {}, options?: RequestOptions) {
		return this.request(
			quoteSandbox,
			{ body: toSandboxQuoteRequest(params) },
			options
		);
	}

	create(
		params?: CreateSandboxFromSnapshotParams,
		options?: Omit<CreateSandboxOptions, 'onBuildLogs'>
	): Promise<Sandbox>;
	create(
		params: CreateSandboxFromImageParams,
		options?: CreateSandboxOptions
	): Promise<Sandbox>;
	async create(
		requested: CreateSandboxParams = {},
		options: CreateSandboxOptions = {}
	): Promise<Sandbox> {
		const { signal, onBuildLogs } = options;
		signal?.throwIfAborted();
		const timeout = options.timeout ?? DEFAULT_SANDBOX_TIMEOUT_SECONDS;
		const deadline = Deadline.after(timeout);
		const params = withCreateDefaults(requested);
		const labels = prepareCreateSandboxLabels(params, timeout);
		const buildInfo = await resolveBuildInfo(
			this.context.client,
			params,
			deadline,
			signal
		);
		let created = await this.request(
			createSandbox,
			{
				headers: idempotencyHeaders(options),
				body: toCreateSandboxRequest(params, {
					labels,
					resources: toResourceRequest(params.resources),
					buildInfo,
				}),
			},
			{ timeout: NO_TIMEOUT_SECONDS, signal: deadline.signal(signal) }
		);
		if (onBuildLogs && isImageBuildState(created.state)) {
			created = await waitForImageBuild(
				this.context.client,
				created,
				timeout,
				deadline,
				signal
			);
			await forwardSandboxBuildLog(
				created,
				this.context.client,
				onBuildLogs,
				signal
			);
		}
		return startedSandbox(this.context, created, {
			timeout: deadline.remainingTimeoutSeconds(),
			signal,
		});
	}

	list(
		{ labels, ...filters }: ListSandboxesQuery = {},
		options?: RequestOptions
	) {
		return this.paginate((cursor) =>
			this.request(
				listSandboxes,
				{
					query: {
						...filters,
						cursor,
						labels: labels ? JSON.stringify(labels) : undefined,
					},
				},
				options
			)
		);
	}
}
