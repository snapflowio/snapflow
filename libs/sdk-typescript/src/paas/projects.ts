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
	type CreateEnvironment,
	type CreateProject,
	createEnvironment,
	createProject,
	type DuplicateProject,
	deleteProject,
	duplicateProject,
	type ExportProject,
	exportProject,
	getProject,
	getProjectStatistics,
	type ImportProject,
	importProject,
	type ListProjectsData,
	listEnvironments,
	listProjects,
	previewProjectImport,
	type ReplaceProjectTags,
	replaceProjectTags,
	type UpdateProject,
	updateProject,
} from '@snapflow/api-client';
import {
	type ApiContext,
	ApiResource,
	type ListQueryOf,
	type RequestOptions,
	sendRequest,
} from '../core/api-resource';
import { PagePromise } from '../core/pagination';
import {
	type IdResolver,
	idOrName,
	knownId,
	NamedHandle,
	onlyMatch,
	ScopedResource,
} from '../core/scope';
import { SnapflowNotFoundError } from '../errors/snapflow-error';
import { Environment } from './environments';
import { Variables } from './variables';

export class Projects extends ApiResource {
	list(query: ListQueryOf<ListProjectsData> = {}, options?: RequestOptions) {
		return this.paginate((cursor) =>
			this.request(listProjects, { query: { ...query, cursor } }, options)
		);
	}

	async create(
		name: string,
		settings: Omit<CreateProject, 'name'> = {},
		options?: RequestOptions
	): Promise<Project> {
		const { id } = await this.request(
			createProject,
			{ body: { ...settings, name } },
			options
		);
		return new Project(this.context, knownId(id));
	}

	statistics(options?: RequestOptions) {
		return this.request(getProjectStatistics, {}, options);
	}

	previewImport(body: ImportProject, options?: RequestOptions) {
		return this.request(previewProjectImport, { body }, options);
	}

	import(body: ImportProject, options?: RequestOptions) {
		return this.request(importProject, { body }, options);
	}
}

export class ProjectEnvironments extends ScopedResource {
	async list(options?: RequestOptions) {
		return this.request(
			listEnvironments,
			{ query: { projectId: await this.scopeId(options) } },
			options
		);
	}

	async create(
		name: string,
		settings: Omit<CreateEnvironment, 'name' | 'projectId'> = {},
		options?: RequestOptions
	): Promise<Environment> {
		const { id } = await this.request(
			createEnvironment,
			{ body: { ...settings, name, projectId: await this.scopeId(options) } },
			options
		);
		return new Environment(this.context, knownId(id));
	}
}

export function projectByName(context: ApiContext, nameOrId: string): Project {
	return new Project(
		context,
		idOrName(nameOrId, (name) =>
			onlyMatch(
				new PagePromise((cursor) =>
					sendRequest(context, listProjects, { query: { name, cursor } })
				),
				(project) => project.name === name,
				`No project named "${name}"`,
				`Several projects are named "${name}". Use the ID of the one you mean.`
			)
		)
	);
}

export class Project extends NamedHandle {
	readonly environments: ProjectEnvironments;
	readonly variables: Variables;

	constructor(context: ApiContext, scopeId: IdResolver) {
		super(context, scopeId);
		this.environments = new ProjectEnvironments(context, scopeId);
		this.variables = new Variables({
			read: async (options) => (await this.get(options)).env,
			write: (env, expectedEnv, options) =>
				this.update({ env, expectedEnv }, options),
		});
	}

	environment(nameOrId: string): Environment {
		return new Environment(
			this.context,
			idOrName(nameOrId, (name) => this.environmentId(name))
		);
	}

	async get(options?: RequestOptions) {
		return this.request(
			getProject,
			{ path: { projectId: await this.scopeId(options) } },
			options
		);
	}

	async update(body: UpdateProject, options?: RequestOptions) {
		return this.request(
			updateProject,
			{ path: { projectId: await this.scopeId(options) }, body },
			options
		);
	}

	async delete(options?: RequestOptions) {
		return this.request(
			deleteProject,
			{ path: { projectId: await this.scopeId(options) } },
			options
		);
	}

	async duplicate(
		body: DuplicateProject,
		options?: RequestOptions
	): Promise<Project> {
		const { projectId } = await this.request(
			duplicateProject,
			{ path: { projectId: await this.scopeId(options) }, body },
			options
		);
		return new Project(this.context, knownId(projectId));
	}

	async replaceTags(body: ReplaceProjectTags, options?: RequestOptions) {
		return this.request(
			replaceProjectTags,
			{ path: { projectId: await this.scopeId(options) }, body },
			options
		);
	}

	async export(body: ExportProject, options?: RequestOptions) {
		return this.request(
			exportProject,
			{ path: { projectId: await this.scopeId(options) }, body },
			options
		);
	}

	private async environmentId(name: string): Promise<string> {
		const { id, environments } = await this.get();
		const match = environments.find((environment) => environment.name === name);
		if (!match) {
			throw new SnapflowNotFoundError(
				`No environment named "${name}" in project ${id}`
			);
		}
		return match.id;
	}
}
