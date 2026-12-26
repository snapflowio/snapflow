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
	type CreateVolumeArchive,
	createVolumeArchive,
	type DeleteVolumeArchiveData,
	deleteVolumeArchive,
	type GetVolumeArchiveDownloadUrlData,
	getVolumeArchive,
	getVolumeArchiveDownloadUrl,
	type ListOrganizationVolumeArchivesData,
	type ListVolumeArchiveFilesData,
	listOrganizationVolumeArchives,
	listVolumeArchiveFiles,
	listVolumeArchiveRuns,
	listVolumeArchives,
	type RestoreVolumeArchive,
	restoreVolumeArchive,
	runVolumeArchive,
	type UpdateVolumeArchive,
	updateVolumeArchive,
} from '@snapflow/api-client';
import {
	ApiResource,
	type ListQueryOf,
	type QueryOf,
	type RequestOptions,
} from '../core/api-resource';
import { ResourceHandle, ScopedResource } from '../core/scope';

export class VolumeArchives extends ApiResource {
	list(
		query: ListQueryOf<ListOrganizationVolumeArchivesData> = {},
		options?: RequestOptions
	) {
		return this.paginate((cursor) =>
			this.request(
				listOrganizationVolumeArchives,
				{ query: { ...query, cursor } },
				options
			)
		);
	}
}

export class ServiceVolumeArchives extends ScopedResource {
	async list(options?: RequestOptions) {
		return this.request(
			listVolumeArchives,
			{ path: { serviceId: await this.scopeId(options) } },
			options
		);
	}

	async create(body: CreateVolumeArchive, options?: RequestOptions) {
		return this.request(
			createVolumeArchive,
			{ path: { serviceId: await this.scopeId(options) }, body },
			options
		);
	}
}

export class ServiceVolumeArchive extends ResourceHandle {
	get(options?: RequestOptions) {
		return this.request(
			getVolumeArchive,
			{ path: { volumeArchiveId: this.id } },
			options
		);
	}

	update(body: UpdateVolumeArchive, options?: RequestOptions) {
		return this.request(
			updateVolumeArchive,
			{ path: { volumeArchiveId: this.id }, body },
			options
		);
	}

	delete(
		query: QueryOf<DeleteVolumeArchiveData> = {},
		options?: RequestOptions
	) {
		return this.request(
			deleteVolumeArchive,
			{ path: { volumeArchiveId: this.id }, query },
			options
		);
	}

	run(options?: RequestOptions) {
		return this.request(
			runVolumeArchive,
			{ path: { volumeArchiveId: this.id } },
			options
		);
	}

	runs(options?: RequestOptions) {
		return this.request(
			listVolumeArchiveRuns,
			{ path: { volumeArchiveId: this.id } },
			options
		);
	}

	files(
		query: QueryOf<ListVolumeArchiveFilesData> = {},
		options?: RequestOptions
	) {
		return this.request(
			listVolumeArchiveFiles,
			{ path: { volumeArchiveId: this.id }, query },
			options
		);
	}

	downloadUrl(
		query: QueryOf<GetVolumeArchiveDownloadUrlData>,
		options?: RequestOptions
	) {
		return this.request(
			getVolumeArchiveDownloadUrl,
			{ path: { volumeArchiveId: this.id }, query },
			options
		);
	}

	restore(body: RestoreVolumeArchive, options?: RequestOptions) {
		return this.request(
			restoreVolumeArchive,
			{ path: { volumeArchiveId: this.id }, body },
			options
		);
	}
}
