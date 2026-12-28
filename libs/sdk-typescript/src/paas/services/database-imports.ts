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
	type CreateDatabaseImport,
	createDatabaseImport,
	type StartDatabaseImport,
	startDatabaseImport,
} from '@snapflow/api-client';
import type { ApiContext, RequestOptions } from '../../core/api-resource';
import { type IdResolver, ScopedResource } from '../../core/scope';

export class DatabaseImports extends ScopedResource {
	async create(body: CreateDatabaseImport, options?: RequestOptions) {
		return this.request(
			createDatabaseImport,
			{ path: { serviceId: await this.scopeId(options) }, body },
			options
		);
	}
}

export class DatabaseImport extends ScopedResource {
	constructor(
		context: ApiContext,
		scopeId: IdResolver,
		readonly id: string
	) {
		super(context, scopeId);
	}

	async start(body: StartDatabaseImport, options?: RequestOptions) {
		return this.request(
			startDatabaseImport,
			{
				path: { serviceId: await this.scopeId(options), importId: this.id },
				body,
			},
			options
		);
	}
}
