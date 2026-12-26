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
	type CreateExposure,
	createSandboxExposure,
	deleteSandboxExposure,
	getSandboxExposure,
	listSandboxExposures,
	type UpdateExposure,
	updateSandboxExposure,
} from '@snapflow/api-client';
import {
	type ApiContext,
	idempotencyHeaders,
	type RequestOptions,
} from '../core/api-resource';
import { type IdResolver, ScopedResource } from '../core/scope';

export class SandboxExposures extends ScopedResource {
	async list(options?: RequestOptions) {
		return this.request(
			listSandboxExposures,
			{ path: { sandboxId: await this.scopeId(options) } },
			options
		);
	}

	async create(body: CreateExposure, options?: RequestOptions) {
		return this.request(
			createSandboxExposure,
			{
				path: { sandboxId: await this.scopeId(options) },
				headers: idempotencyHeaders(options),
				body,
			},
			options
		);
	}
}

export class SandboxExposure extends ScopedResource {
	constructor(
		context: ApiContext,
		scopeId: IdResolver,
		readonly id: string
	) {
		super(context, scopeId);
	}

	async get(options?: RequestOptions) {
		return this.request(
			getSandboxExposure,
			{ path: { sandboxId: await this.scopeId(options), exposureId: this.id } },
			options
		);
	}

	async update(body: UpdateExposure, options?: RequestOptions) {
		return this.request(
			updateSandboxExposure,
			{
				path: { sandboxId: await this.scopeId(options), exposureId: this.id },
				body,
			},
			options
		);
	}

	async delete(options?: RequestOptions) {
		return this.request(
			deleteSandboxExposure,
			{ path: { sandboxId: await this.scopeId(options), exposureId: this.id } },
			options
		);
	}
}
