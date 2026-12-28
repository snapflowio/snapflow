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
	type CreateSshAccessData,
	createSshAccess,
	listSshAccess,
	revokeSshAccessGrant,
} from '@snapflow/api-client';
import {
	type ApiContext,
	idempotencyHeaders,
	type QueryOf,
	type RequestOptions,
} from '../core/api-resource';
import { type IdResolver, ScopedResource } from '../core/scope';

export class SandboxSshGrants extends ScopedResource {
	async create(
		query: QueryOf<CreateSshAccessData> = {},
		options?: RequestOptions
	) {
		return this.request(
			createSshAccess,
			{
				path: { sandboxIdOrName: await this.scopeId(options) },
				headers: idempotencyHeaders(options),
				query,
			},
			options
		);
	}

	async list(options?: RequestOptions) {
		return this.request(
			listSshAccess,
			{ path: { sandboxIdOrName: await this.scopeId(options) } },
			options
		);
	}
}

export class SandboxSshGrant extends ScopedResource {
	constructor(
		context: ApiContext,
		scopeId: IdResolver,
		readonly id: string
	) {
		super(context, scopeId);
	}

	async revoke(options?: RequestOptions) {
		return this.request(
			revokeSshAccessGrant,
			{
				path: {
					sandboxIdOrName: await this.scopeId(options),
					accessId: this.id,
				},
			},
			options
		);
	}
}
