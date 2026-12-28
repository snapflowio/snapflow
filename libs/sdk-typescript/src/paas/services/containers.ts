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
	listServiceContainers,
	type RestartServiceContainer,
	restartServiceContainer,
} from '@snapflow/api-client';
import {
	type ApiContext,
	type RequestOptions,
	rolloutOptions,
} from '../../core/api-resource';
import { type IdResolver, ScopedResource } from '../../core/scope';

export class ServiceContainers extends ScopedResource {
	async list(options?: RequestOptions) {
		return this.request(
			listServiceContainers,
			{ path: { serviceId: await this.scopeId(options) } },
			options
		);
	}
}

export class ServiceContainer extends ScopedResource {
	constructor(
		context: ApiContext,
		scopeId: IdResolver,
		readonly name: string
	) {
		super(context, scopeId);
	}

	async restart(body: RestartServiceContainer, options?: RequestOptions) {
		return this.request(
			restartServiceContainer,
			{
				path: { serviceId: await this.scopeId(options), container: this.name },
				body,
			},
			rolloutOptions(options)
		);
	}
}
