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
	type CreateRegistry,
	createRegistry,
	deleteRegistry,
	getRegistry,
	listRegistries,
	type TestRegistry,
	testRegistry,
	testStoredRegistry,
	type UpdateRegistry,
	updateRegistry,
} from '@snapflow/api-client';
import {
	ApiResource,
	idempotencyHeaders,
	type RequestOptions,
} from './core/api-resource';
import { ResourceHandle } from './core/scope';

export class Registries extends ApiResource {
	list(options?: RequestOptions) {
		return this.request(listRegistries, {}, options);
	}

	create(body: CreateRegistry, options?: RequestOptions) {
		return this.request(
			createRegistry,
			{ headers: idempotencyHeaders(options), body },
			options
		);
	}

	test(body: TestRegistry, options?: RequestOptions) {
		return this.request(testRegistry, { body }, options);
	}
}

export class Registry extends ResourceHandle {
	get(options?: RequestOptions) {
		return this.request(getRegistry, { path: { id: this.id } }, options);
	}

	update(body: UpdateRegistry, options?: RequestOptions) {
		return this.request(
			updateRegistry,
			{ path: { id: this.id }, body },
			options
		);
	}

	delete(options?: RequestOptions) {
		return this.request(deleteRegistry, { path: { id: this.id } }, options);
	}

	test(options?: RequestOptions) {
		return this.request(testStoredRegistry, { path: { id: this.id } }, options);
	}
}
