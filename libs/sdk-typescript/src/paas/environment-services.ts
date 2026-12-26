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
	type CreateApplication,
	type CreateCompose,
	type CreateDatabase,
	createApplication,
	createCompose,
	createDatabase,
	type DatabaseEngine,
	type DeployTemplate,
	deployEnvironmentServices,
	deployTemplate,
	type ListServicesData,
	listServices,
	startEnvironmentServices,
	stopEnvironmentServices,
} from '@snapflow/api-client';
import type { ListQueryOf, RequestOptions } from '../core/api-resource';
import { knownId, ScopedResource } from '../core/scope';
import { Service } from './services/service';

type ServiceSettings<TBody> = Omit<TBody, 'environmentId' | 'name'>;

export class EnvironmentServices extends ScopedResource {
	list(
		query: Omit<ListQueryOf<ListServicesData>, 'environmentId'> = {},
		options?: RequestOptions
	) {
		return this.paginate(async (cursor) =>
			this.request(
				listServices,
				{
					query: {
						...query,
						environmentId: await this.scopeId(options),
						cursor,
					},
				},
				options
			)
		);
	}

	async createApplication(
		name: string,
		settings: ServiceSettings<CreateApplication> = {},
		options?: RequestOptions
	): Promise<Service> {
		return this.handle(
			await this.request(
				createApplication,
				{
					body: {
						...settings,
						name,
						environmentId: await this.scopeId(options),
					},
				},
				options
			)
		);
	}

	async createCompose(
		name: string,
		settings: ServiceSettings<CreateCompose> = {},
		options?: RequestOptions
	): Promise<Service> {
		return this.handle(
			await this.request(
				createCompose,
				{
					body: {
						...settings,
						name,
						environmentId: await this.scopeId(options),
					},
				},
				options
			)
		);
	}

	async createDatabase(
		name: string,
		engine: DatabaseEngine,
		settings: Omit<ServiceSettings<CreateDatabase>, 'engine'> = {},
		options?: RequestOptions
	): Promise<Service> {
		return this.handle(
			await this.request(
				createDatabase,
				{
					body: {
						...settings,
						name,
						engine,
						environmentId: await this.scopeId(options),
					},
				},
				options
			)
		);
	}

	async createFromTemplate(
		templateId: string,
		settings: Omit<DeployTemplate, 'environmentId'> = {},
		options?: RequestOptions
	): Promise<Service> {
		return this.handle(
			await this.request(
				deployTemplate,
				{
					path: { templateId },
					body: { ...settings, environmentId: await this.scopeId(options) },
				},
				options
			)
		);
	}

	async deploy(serviceIds: string[], options?: RequestOptions) {
		return this.request(
			deployEnvironmentServices,
			{
				path: { environmentId: await this.scopeId(options) },
				body: { serviceIds },
			},
			options
		);
	}

	async start(serviceIds: string[], options?: RequestOptions) {
		return this.request(
			startEnvironmentServices,
			{
				path: { environmentId: await this.scopeId(options) },
				body: { serviceIds },
			},
			options
		);
	}

	async stop(serviceIds: string[], options?: RequestOptions) {
		return this.request(
			stopEnvironmentServices,
			{
				path: { environmentId: await this.scopeId(options) },
				body: { serviceIds },
			},
			options
		);
	}

	private handle({ id }: { id: string }): Service {
		return new Service(this.context, knownId(id));
	}
}
