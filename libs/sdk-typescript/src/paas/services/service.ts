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
	type DeleteServiceData,
	type DeployService,
	deleteService,
	deployService,
	type GetServiceLogsData,
	type GetServiceRepositoryFileData,
	type GetServiceRepositoryTreeData,
	getService,
	getServiceChanges,
	getServiceLogs,
	getServiceMaintenance,
	getServiceRepositoryFile,
	getServiceRepositoryTree,
	type MoveService,
	moveService,
	type OpenServiceSession,
	openServiceFiles,
	openServiceLiveLogs,
	openServiceTerminal,
	type ReplaceServiceTags,
	redeployService,
	reloadService,
	replaceServiceTags,
	type SaveServiceMaintenance,
	ServiceKind,
	saveServiceMaintenance,
	startService,
	stopService,
} from '@snapflow/api-client';
import {
	type ApiContext,
	type QueryOf,
	type RequestOptions,
	rolloutOptions,
} from '../../core/api-resource';
import type { FollowOptions } from '../../core/followable';
import { type IdResolver, memoized } from '../../core/scope';
import { Deployment } from '../deployments';
import { type LogStream, logStream } from '../log-stream';
import { type VariableStore, Variables } from '../variables';
import { ServiceResources } from './service-resources';

const RUNNING_SERVICE_LOGS_NEVER_FINISH = async () => false;

export class Service extends ServiceResources {
	readonly variables: Variables;
	private readonly serviceKind = memoized(async () => (await this.get()).kind);

	constructor(context: ApiContext, scopeId: IdResolver) {
		super(context, scopeId);
		this.variables = new Variables(this.variableStore());
	}

	async get(options?: RequestOptions) {
		return this.request(
			getService,
			{ path: { serviceId: await this.scopeId(options) } },
			options
		);
	}

	async delete(
		query: QueryOf<DeleteServiceData> = {},
		options?: RequestOptions
	) {
		return this.request(
			deleteService,
			{ path: { serviceId: await this.scopeId(options) }, query },
			options
		);
	}

	async deploy(
		body: DeployService = {},
		options?: RequestOptions
	): Promise<Deployment> {
		const { id } = await this.request(
			deployService,
			{ path: { serviceId: await this.scopeId(options) }, body },
			options
		);
		return new Deployment(this.context, id);
	}

	async redeploy(
		body: DeployService = {},
		options?: RequestOptions
	): Promise<Deployment> {
		const { id } = await this.request(
			redeployService,
			{ path: { serviceId: await this.scopeId(options) }, body },
			options
		);
		return new Deployment(this.context, id);
	}

	async reload(options?: RequestOptions) {
		return this.request(
			reloadService,
			{ path: { serviceId: await this.scopeId(options) } },
			rolloutOptions(options)
		);
	}

	async start(options?: RequestOptions) {
		return this.request(
			startService,
			{ path: { serviceId: await this.scopeId(options) } },
			options
		);
	}

	async stop(options?: RequestOptions) {
		return this.request(
			stopService,
			{ path: { serviceId: await this.scopeId(options) } },
			options
		);
	}

	async move(body: MoveService, options?: RequestOptions) {
		return this.request(
			moveService,
			{ path: { serviceId: await this.scopeId(options) }, body },
			options
		);
	}

	async changes(options?: RequestOptions) {
		return this.request(
			getServiceChanges,
			{ path: { serviceId: await this.scopeId(options) } },
			options
		);
	}

	async replaceTags(body: ReplaceServiceTags, options?: RequestOptions) {
		return this.request(
			replaceServiceTags,
			{ path: { serviceId: await this.scopeId(options) }, body },
			options
		);
	}

	logs(
		query: QueryOf<GetServiceLogsData> = {},
		options: FollowOptions = {}
	): LogStream {
		return logStream(
			async (tail) =>
				this.request(
					getServiceLogs,
					{
						path: { serviceId: await this.scopeId(options) },
						query: { ...query, tail },
					},
					options
				),
			RUNNING_SERVICE_LOGS_NEVER_FINISH,
			query.tail,
			options
		);
	}

	async maintenance(options?: RequestOptions) {
		return this.request(
			getServiceMaintenance,
			{ path: { serviceId: await this.scopeId(options) } },
			options
		);
	}

	async saveMaintenance(
		body: SaveServiceMaintenance,
		options?: RequestOptions
	) {
		return this.request(
			saveServiceMaintenance,
			{ path: { serviceId: await this.scopeId(options) }, body },
			options
		);
	}

	async repositoryTree(
		query: QueryOf<GetServiceRepositoryTreeData> = {},
		options?: RequestOptions
	) {
		return this.request(
			getServiceRepositoryTree,
			{ path: { serviceId: await this.scopeId(options) }, query },
			options
		);
	}

	async repositoryFile(
		query: QueryOf<GetServiceRepositoryFileData>,
		options?: RequestOptions
	) {
		return this.request(
			getServiceRepositoryFile,
			{ path: { serviceId: await this.scopeId(options) }, query },
			options
		);
	}

	async openTerminal(body: OpenServiceSession = {}, options?: RequestOptions) {
		return this.request(
			openServiceTerminal,
			{ path: { serviceId: await this.scopeId(options) }, body },
			options
		);
	}

	async openFiles(body: OpenServiceSession = {}, options?: RequestOptions) {
		return this.request(
			openServiceFiles,
			{ path: { serviceId: await this.scopeId(options) }, body },
			options
		);
	}

	async openLiveLogs(body: OpenServiceSession = {}, options?: RequestOptions) {
		return this.request(
			openServiceLiveLogs,
			{ path: { serviceId: await this.scopeId(options) }, body },
			options
		);
	}

	private async kindSettings() {
		const settings = {
			[ServiceKind.Application]: this.application,
			[ServiceKind.Compose]: this.compose,
			[ServiceKind.Database]: this.database,
		};
		return settings[await this.serviceKind()];
	}

	private variableStore(): VariableStore {
		return {
			read: async (options) =>
				(await (await this.kindSettings()).get(options)).env,
			write: async (env, expectedEnv, options) =>
				(await this.kindSettings()).saveEnvironment(
					{ env, expectedEnv },
					options
				),
		};
	}
}
