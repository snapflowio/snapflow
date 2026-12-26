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
	type GrowServiceDataVolume,
	getServiceDataVolume,
	growServiceDataVolume,
	listServiceVolumes,
	type RestoreServiceVolume,
	restoreServiceVolume,
} from '@snapflow/api-client';
import type { ApiContext, RequestOptions } from '../../core/api-resource';
import { type IdResolver, ScopedResource } from '../../core/scope';
import { ServiceMount, ServiceMounts } from './mounts';

export class ServiceStorage extends ScopedResource {
	readonly mounts: ServiceMounts;

	constructor(context: ApiContext, scopeId: IdResolver) {
		super(context, scopeId);
		this.mounts = new ServiceMounts(context, scopeId);
	}

	mount(mountId: string): ServiceMount {
		return new ServiceMount(this.context, mountId);
	}

	async volumes(options?: RequestOptions) {
		return this.request(
			listServiceVolumes,
			{ path: { serviceId: await this.scopeId(options) } },
			options
		);
	}

	async restoreVolume(body: RestoreServiceVolume, options?: RequestOptions) {
		return this.request(
			restoreServiceVolume,
			{ path: { serviceId: await this.scopeId(options) }, body },
			options
		);
	}

	async dataVolume(options?: RequestOptions) {
		return this.request(
			getServiceDataVolume,
			{ path: { serviceId: await this.scopeId(options) } },
			options
		);
	}

	async growDataVolume(body: GrowServiceDataVolume, options?: RequestOptions) {
		return this.request(
			growServiceDataVolume,
			{ path: { serviceId: await this.scopeId(options) }, body },
			options
		);
	}
}
