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
	type CreateDestination,
	createDestination,
	type DeleteDestinationData,
	deleteDestination,
	getDestination,
	type ListDestinationFilesData,
	listDestinationFiles,
	listDestinations,
	type TestDestination,
	testDestination,
	testStoredDestination,
	type UpdateDestination,
	updateDestination,
} from '@snapflow/api-client';
import {
	ApiResource,
	type QueryOf,
	type RequestOptions,
} from '../core/api-resource';
import { ResourceHandle } from '../core/scope';

export class Destinations extends ApiResource {
	list(options?: RequestOptions) {
		return this.request(listDestinations, {}, options);
	}

	create(body: CreateDestination, options?: RequestOptions) {
		return this.request(createDestination, { body }, options);
	}

	test(body: TestDestination, options?: RequestOptions) {
		return this.request(testDestination, { body }, options);
	}
}

export class Destination extends ResourceHandle {
	get(options?: RequestOptions) {
		return this.request(
			getDestination,
			{ path: { destinationId: this.id } },
			options
		);
	}

	update(body: UpdateDestination, options?: RequestOptions) {
		return this.request(
			updateDestination,
			{ path: { destinationId: this.id }, body },
			options
		);
	}

	delete(query: QueryOf<DeleteDestinationData> = {}, options?: RequestOptions) {
		return this.request(
			deleteDestination,
			{ path: { destinationId: this.id }, query },
			options
		);
	}

	test(options?: RequestOptions) {
		return this.request(
			testStoredDestination,
			{ path: { destinationId: this.id } },
			options
		);
	}

	files(
		query: QueryOf<ListDestinationFilesData> = {},
		options?: RequestOptions
	) {
		return this.request(
			listDestinationFiles,
			{ path: { destinationId: this.id }, query },
			options
		);
	}
}
