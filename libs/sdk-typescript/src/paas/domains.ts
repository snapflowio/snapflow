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
	type CreateDomain,
	createServiceDomain,
	deleteDomain,
	generateServiceDomain,
	getDomain,
	type ListDomainsData,
	listDomains,
	listServiceDomains,
	type UpdateDomain,
	updateDomain,
	validateDomain,
} from '@snapflow/api-client';
import {
	ApiResource,
	type ListQueryOf,
	type RequestOptions,
} from '../core/api-resource';
import { ResourceHandle, ScopedResource } from '../core/scope';

export class Domains extends ApiResource {
	list(query: ListQueryOf<ListDomainsData> = {}, options?: RequestOptions) {
		return this.paginate((cursor) =>
			this.request(listDomains, { query: { ...query, cursor } }, options)
		);
	}
}

export class ServiceDomains extends ScopedResource {
	async list(options?: RequestOptions) {
		return this.request(
			listServiceDomains,
			{ path: { serviceId: await this.scopeId(options) } },
			options
		);
	}

	async create(
		host: string,
		settings: Omit<CreateDomain, 'host'> = {},
		options?: RequestOptions
	) {
		return this.request(
			createServiceDomain,
			{
				path: { serviceId: await this.scopeId(options) },
				body: { ...settings, host },
			},
			options
		);
	}

	async generate(options?: RequestOptions) {
		return this.request(
			generateServiceDomain,
			{ path: { serviceId: await this.scopeId(options) } },
			options
		);
	}
}

export class ServiceDomain extends ResourceHandle {
	get(options?: RequestOptions) {
		return this.request(getDomain, { path: { domainId: this.id } }, options);
	}

	update(body: UpdateDomain, options?: RequestOptions) {
		return this.request(
			updateDomain,
			{ path: { domainId: this.id }, body },
			options
		);
	}

	delete(options?: RequestOptions) {
		return this.request(deleteDomain, { path: { domainId: this.id } }, options);
	}

	validate(options?: RequestOptions) {
		return this.request(
			validateDomain,
			{ path: { domainId: this.id } },
			options
		);
	}
}
