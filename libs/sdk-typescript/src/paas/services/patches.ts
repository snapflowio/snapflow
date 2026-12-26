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
	type CreateServicePatch,
	createServicePatch,
	deletePatch,
	listServicePatches,
	type UpdateServicePatch,
	updatePatch,
} from '@snapflow/api-client';
import type { RequestOptions } from '../../core/api-resource';
import { ResourceHandle, ScopedResource } from '../../core/scope';

export class ServicePatches extends ScopedResource {
	async list(options?: RequestOptions) {
		return this.request(
			listServicePatches,
			{ path: { serviceId: await this.scopeId(options) } },
			options
		);
	}

	async create(body: CreateServicePatch, options?: RequestOptions) {
		return this.request(
			createServicePatch,
			{ path: { serviceId: await this.scopeId(options) }, body },
			options
		);
	}
}

export class ServicePatch extends ResourceHandle {
	update(body: UpdateServicePatch, options?: RequestOptions) {
		return this.request(
			updatePatch,
			{ path: { patchId: this.id }, body },
			options
		);
	}

	delete(options?: RequestOptions) {
		return this.request(deletePatch, { path: { patchId: this.id } }, options);
	}
}
