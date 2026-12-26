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
	type CreateServiceMount,
	createServiceMount,
	deleteMount,
	listServiceMounts,
	type UpdateServiceMount,
	updateMount,
} from '@snapflow/api-client';
import type { RequestOptions } from '../../core/api-resource';
import { ResourceHandle, ScopedResource } from '../../core/scope';

export class ServiceMounts extends ScopedResource {
	async list(options?: RequestOptions) {
		return this.request(
			listServiceMounts,
			{ path: { serviceId: await this.scopeId(options) } },
			options
		);
	}

	async create(body: CreateServiceMount, options?: RequestOptions) {
		return this.request(
			createServiceMount,
			{ path: { serviceId: await this.scopeId(options) }, body },
			options
		);
	}
}

export class ServiceMount extends ResourceHandle {
	update(body: UpdateServiceMount, options?: RequestOptions) {
		return this.request(
			updateMount,
			{ path: { mountId: this.id }, body },
			options
		);
	}

	delete(options?: RequestOptions) {
		return this.request(deleteMount, { path: { mountId: this.id } }, options);
	}
}
