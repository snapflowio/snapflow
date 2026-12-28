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
	bookmarkTemplate,
	type GetTemplateLogoData,
	getTemplate,
	getTemplateLogo,
	type ListTemplatesData,
	listTemplates,
	listTemplateTags,
	unbookmarkTemplate,
} from '@snapflow/api-client';
import {
	ApiResource,
	type QueryOf,
	type RequestOptions,
} from '../core/api-resource';
import { ResourceHandle } from '../core/scope';

export class Templates extends ApiResource {
	list(query: QueryOf<ListTemplatesData> = {}, options?: RequestOptions) {
		return this.request(listTemplates, { query }, options);
	}

	tags(options?: RequestOptions) {
		return this.request(listTemplateTags, {}, options);
	}
}

export class Template extends ResourceHandle {
	get(options?: RequestOptions) {
		return this.request(
			getTemplate,
			{ path: { templateId: this.id } },
			options
		);
	}

	bookmark(options?: RequestOptions) {
		return this.request(
			bookmarkTemplate,
			{ path: { templateId: this.id } },
			options
		);
	}

	unbookmark(options?: RequestOptions) {
		return this.request(
			unbookmarkTemplate,
			{ path: { templateId: this.id } },
			options
		);
	}

	logo(query: QueryOf<GetTemplateLogoData> = {}, options?: RequestOptions) {
		return this.request(
			getTemplateLogo,
			{ path: { templateId: this.id }, query },
			options
		);
	}
}
