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
	type CreateTag,
	createTag,
	deleteTag,
	getTag,
	listTags,
	type UpdateTag,
	updateTag,
} from '@snapflow/api-client';
import { ApiResource, type RequestOptions } from '../core/api-resource';
import { ResourceHandle } from '../core/scope';

export class Tags extends ApiResource {
	list(options?: RequestOptions) {
		return this.request(listTags, {}, options);
	}

	create(body: CreateTag, options?: RequestOptions) {
		return this.request(createTag, { body }, options);
	}
}

export class Tag extends ResourceHandle {
	get(options?: RequestOptions) {
		return this.request(getTag, { path: { tagId: this.id } }, options);
	}

	update(body: UpdateTag, options?: RequestOptions) {
		return this.request(updateTag, { path: { tagId: this.id }, body }, options);
	}

	delete(options?: RequestOptions) {
		return this.request(deleteTag, { path: { tagId: this.id } }, options);
	}
}
