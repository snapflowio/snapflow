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
	type CreateServiceBackup,
	createServiceBackup,
	type DeleteServiceBackupData,
	deleteServiceBackup,
	type GetServiceBackupDownloadUrlData,
	getServiceBackup,
	getServiceBackupDownloadUrl,
	type ListOrganizationBackupsData,
	type ListServiceBackupFilesData,
	listOrganizationBackups,
	listServiceBackupFiles,
	listServiceBackupRuns,
	listServiceBackups,
	type RestoreServiceBackup,
	restoreServiceBackup,
	runServiceBackup,
	type UpdateServiceBackup,
	updateServiceBackup,
} from '@snapflow/api-client';
import {
	ApiResource,
	type ListQueryOf,
	type QueryOf,
	type RequestOptions,
} from '../core/api-resource';
import { ResourceHandle, ScopedResource } from '../core/scope';

export class Backups extends ApiResource {
	list(
		query: ListQueryOf<ListOrganizationBackupsData> = {},
		options?: RequestOptions
	) {
		return this.paginate((cursor) =>
			this.request(
				listOrganizationBackups,
				{ query: { ...query, cursor } },
				options
			)
		);
	}
}

export class ServiceBackups extends ScopedResource {
	async list(options?: RequestOptions) {
		return this.request(
			listServiceBackups,
			{ path: { serviceId: await this.scopeId(options) } },
			options
		);
	}

	async create(body: CreateServiceBackup, options?: RequestOptions) {
		return this.request(
			createServiceBackup,
			{ path: { serviceId: await this.scopeId(options) }, body },
			options
		);
	}
}

export class ServiceBackup extends ResourceHandle {
	get(options?: RequestOptions) {
		return this.request(
			getServiceBackup,
			{ path: { backupId: this.id } },
			options
		);
	}

	update(body: UpdateServiceBackup, options?: RequestOptions) {
		return this.request(
			updateServiceBackup,
			{ path: { backupId: this.id }, body },
			options
		);
	}

	delete(
		query: QueryOf<DeleteServiceBackupData> = {},
		options?: RequestOptions
	) {
		return this.request(
			deleteServiceBackup,
			{ path: { backupId: this.id }, query },
			options
		);
	}

	run(options?: RequestOptions) {
		return this.request(
			runServiceBackup,
			{ path: { backupId: this.id } },
			options
		);
	}

	runs(options?: RequestOptions) {
		return this.request(
			listServiceBackupRuns,
			{ path: { backupId: this.id } },
			options
		);
	}

	files(
		query: QueryOf<ListServiceBackupFilesData> = {},
		options?: RequestOptions
	) {
		return this.request(
			listServiceBackupFiles,
			{ path: { backupId: this.id }, query },
			options
		);
	}

	downloadUrl(
		query: QueryOf<GetServiceBackupDownloadUrlData>,
		options?: RequestOptions
	) {
		return this.request(
			getServiceBackupDownloadUrl,
			{ path: { backupId: this.id }, query },
			options
		);
	}

	restore(body: RestoreServiceBackup, options?: RequestOptions) {
		return this.request(
			restoreServiceBackup,
			{ path: { backupId: this.id }, body },
			options
		);
	}
}
