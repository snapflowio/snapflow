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
	type GetListingData,
	getListing,
	getListingHost,
	type ListListingsData,
	listListings,
	listMachineLocations,
} from '@snapflow/api-client';
import {
	ApiResource,
	type ListQueryOf,
	type QueryOf,
	type RequestOptions,
} from '../core/api-resource';
import { ResourceHandle } from '../core/scope';

export class Listings extends ApiResource {
	list(query: ListQueryOf<ListListingsData> = {}, options?: RequestOptions) {
		return this.paginate((cursor) =>
			this.request(listListings, { query: { ...query, cursor } }, options)
		);
	}

	locations(options?: RequestOptions) {
		return this.request(listMachineLocations, {}, options);
	}
}

export class Listing extends ResourceHandle {
	get(query: QueryOf<GetListingData> = {}, options?: RequestOptions) {
		return this.request(
			getListing,
			{ path: { machineId: this.id }, query },
			options
		);
	}

	host(options?: RequestOptions) {
		return this.request(
			getListingHost,
			{ path: { machineId: this.id } },
			options
		);
	}
}
