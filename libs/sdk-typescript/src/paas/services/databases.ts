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
	type ChangeDatabasePassword,
	type ChangeDatabaseVolume,
	changeDatabasePassword,
	changeDatabaseVolume,
	getDatabase,
	getDatabaseCredentials,
	listUsableDatabaseVolumes,
	type RebuildDatabase,
	type RestoreDatabase,
	rebuildDatabase,
	restoreDatabase,
	type SaveDatabaseEnvironment,
	type SaveDatabaseExternalPort,
	saveDatabaseEnvironment,
	saveDatabaseExternalPort,
	type UpdateDatabase,
	updateDatabase,
} from '@snapflow/api-client';
import {
	type ApiContext,
	type RequestOptions,
	rolloutOptions,
} from '../../core/api-resource';
import { type IdResolver, ScopedResource } from '../../core/scope';
import { DatabaseImport, DatabaseImports } from './database-imports';

export class ServiceDatabase extends ScopedResource {
	readonly imports: DatabaseImports;

	constructor(context: ApiContext, scopeId: IdResolver) {
		super(context, scopeId);
		this.imports = new DatabaseImports(context, scopeId);
	}

	import(importId: string): DatabaseImport {
		return new DatabaseImport(this.context, this.scopeId, importId);
	}

	async get(options?: RequestOptions) {
		return this.request(
			getDatabase,
			{ path: { databaseId: await this.scopeId(options) } },
			options
		);
	}

	async update(body: UpdateDatabase, options?: RequestOptions) {
		return this.request(
			updateDatabase,
			{ path: { databaseId: await this.scopeId(options) }, body },
			options
		);
	}

	async credentials(options?: RequestOptions) {
		return this.request(
			getDatabaseCredentials,
			{ path: { databaseId: await this.scopeId(options) } },
			options
		);
	}

	async saveEnvironment(
		body: SaveDatabaseEnvironment,
		options?: RequestOptions
	) {
		return this.request(
			saveDatabaseEnvironment,
			{ path: { databaseId: await this.scopeId(options) }, body },
			options
		);
	}

	async saveExternalPort(
		body: SaveDatabaseExternalPort,
		options?: RequestOptions
	) {
		return this.request(
			saveDatabaseExternalPort,
			{ path: { databaseId: await this.scopeId(options) }, body },
			options
		);
	}

	async changePassword(body: ChangeDatabasePassword, options?: RequestOptions) {
		return this.request(
			changeDatabasePassword,
			{ path: { databaseId: await this.scopeId(options) }, body },
			rolloutOptions(options)
		);
	}

	async rebuild(body: RebuildDatabase, options?: RequestOptions) {
		return this.request(
			rebuildDatabase,
			{ path: { databaseId: await this.scopeId(options) }, body },
			rolloutOptions(options)
		);
	}

	async usableVolumes(options?: RequestOptions) {
		return this.request(
			listUsableDatabaseVolumes,
			{ path: { databaseId: await this.scopeId(options) } },
			options
		);
	}

	async changeVolume(body: ChangeDatabaseVolume, options?: RequestOptions) {
		return this.request(
			changeDatabaseVolume,
			{ path: { databaseId: await this.scopeId(options) }, body },
			rolloutOptions(options)
		);
	}

	async restore(body: RestoreDatabase, options?: RequestOptions) {
		return this.request(
			restoreDatabase,
			{ path: { serviceId: await this.scopeId(options) }, body },
			options
		);
	}
}
