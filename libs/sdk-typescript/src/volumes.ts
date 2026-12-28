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
	type CreateVolume,
	createVolume,
	deleteVolume,
	deleteVolumeOldDisk,
	getVolume,
	getVolumeByName,
	type ListVolumesData,
	listVolumes,
	restoreVolume,
	type UpdateVolume,
	updateVolume,
} from '@snapflow/api-client';
import {
	type ApiContext,
	ApiResource,
	idempotencyHeaders,
	type ListQueryOf,
	type RequestOptions,
	sendRequest,
} from './core/api-resource';
import { idOrName, NamedHandle } from './core/scope';

export class Volumes extends ApiResource {
	list(query: ListQueryOf<ListVolumesData> = {}, options?: RequestOptions) {
		return this.paginate((cursor) =>
			this.request(listVolumes, { query: { ...query, cursor } }, options)
		);
	}

	create(body: CreateVolume, options?: RequestOptions) {
		return this.request(
			createVolume,
			{ headers: idempotencyHeaders(options), body },
			options
		);
	}
}

export function volumeByName(context: ApiContext, nameOrId: string): Volume {
	return new Volume(
		context,
		idOrName(
			nameOrId,
			async (name) =>
				(await sendRequest(context, getVolumeByName, { path: { name } })).id
		)
	);
}

export class Volume extends NamedHandle {
	async get(options?: RequestOptions) {
		return this.request(
			getVolume,
			{ path: { volumeId: await this.scopeId(options) } },
			options
		);
	}

	async update(body: UpdateVolume, options?: RequestOptions) {
		return this.request(
			updateVolume,
			{ path: { volumeId: await this.scopeId(options) }, body },
			options
		);
	}

	async delete(options?: RequestOptions) {
		return this.request(
			deleteVolume,
			{ path: { volumeId: await this.scopeId(options) } },
			options
		);
	}

	async deleteOldDisk(options?: RequestOptions) {
		return this.request(
			deleteVolumeOldDisk,
			{ path: { volumeId: await this.scopeId(options) } },
			options
		);
	}

	async restore(options?: RequestOptions) {
		return this.request(
			restoreVolume,
			{
				path: { volumeId: await this.scopeId(options) },
				headers: idempotencyHeaders(options),
			},
			options
		);
	}
}
