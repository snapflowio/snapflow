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
	type DuplicateEnvironment,
	deleteEnvironment,
	duplicateEnvironment,
	getEnvironment,
	listServices,
	type RelocateEnvironment,
	relocateEnvironment,
	type UpdateEnvironment,
	updateEnvironment,
} from '@snapflow/api-client';
import type { ApiContext, RequestOptions } from '../core/api-resource';
import { PagePromise } from '../core/pagination';
import {
	type IdResolver,
	idOrName,
	knownId,
	NamedHandle,
	onlyMatch,
} from '../core/scope';
import { EnvironmentServices } from './environment-services';
import { Service } from './services/service';
import { Variables } from './variables';

export class Environment extends NamedHandle {
	readonly services: EnvironmentServices;
	readonly variables: Variables;

	constructor(context: ApiContext, scopeId: IdResolver) {
		super(context, scopeId);
		this.services = new EnvironmentServices(context, scopeId);
		this.variables = new Variables({
			read: async (options) => (await this.get(options)).env,
			write: (env, expectedEnv, options) =>
				this.update({ env, expectedEnv }, options),
		});
	}

	service(nameOrId: string): Service {
		return new Service(
			this.context,
			idOrName(nameOrId, (name) => this.serviceId(name))
		);
	}

	async get(options?: RequestOptions) {
		return this.request(
			getEnvironment,
			{ path: { environmentId: await this.scopeId(options) } },
			options
		);
	}

	async update(body: UpdateEnvironment, options?: RequestOptions) {
		return this.request(
			updateEnvironment,
			{ path: { environmentId: await this.scopeId(options) }, body },
			options
		);
	}

	async delete(options?: RequestOptions) {
		return this.request(
			deleteEnvironment,
			{ path: { environmentId: await this.scopeId(options) } },
			options
		);
	}

	async duplicate(
		name: string,
		settings: Omit<DuplicateEnvironment, 'name'> = {},
		options?: RequestOptions
	): Promise<Environment> {
		const { id } = await this.request(
			duplicateEnvironment,
			{
				path: { environmentId: await this.scopeId(options) },
				body: { ...settings, name },
			},
			options
		);
		return new Environment(this.context, knownId(id));
	}

	async relocate(body: RelocateEnvironment, options?: RequestOptions) {
		return this.request(
			relocateEnvironment,
			{ path: { environmentId: await this.scopeId(options) }, body },
			options
		);
	}

	private async serviceId(name: string): Promise<string> {
		const environmentId = await this.scopeId();
		return onlyMatch(
			new PagePromise((cursor) =>
				this.request(listServices, {
					query: { environmentId, q: name, cursor },
				})
			),
			(service) => service.name === name || service.appName === name,
			`No service named "${name}" in environment ${environmentId}`,
			`Several services are named "${name}" in environment ${environmentId}. Use the app name or the ID of the one you mean.`
		);
	}
}
