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
	cleanComposeQueue,
	disconnectComposeGitSource,
	type GitProviderType,
	getCompose,
	getComposeDeployWebhook,
	getConvertedCompose,
	type ListComposeServicesData,
	listComposeDatabases,
	listComposeServices,
	refreshComposeToken,
	type SaveComposeEnvironment,
	type SaveComposeFile,
	type SaveComposeGitProviderSource,
	type SaveComposeGitSource,
	saveComposeEnvironment,
	saveComposeFile,
	saveComposeGitProviderSource,
	saveComposeGitSource,
	type UpdateCompose,
	updateCompose,
} from '@snapflow/api-client';
import type { QueryOf, RequestOptions } from '../../core/api-resource';
import { ScopedResource } from '../../core/scope';

export class ServiceCompose extends ScopedResource {
	async get(options?: RequestOptions) {
		return this.request(
			getCompose,
			{ path: { composeId: await this.scopeId(options) } },
			options
		);
	}

	async update(body: UpdateCompose, options?: RequestOptions) {
		return this.request(
			updateCompose,
			{ path: { composeId: await this.scopeId(options) }, body },
			options
		);
	}

	async saveEnvironment(
		body: SaveComposeEnvironment,
		options?: RequestOptions
	) {
		return this.request(
			saveComposeEnvironment,
			{ path: { composeId: await this.scopeId(options) }, body },
			options
		);
	}

	async saveFile(body: SaveComposeFile, options?: RequestOptions) {
		return this.request(
			saveComposeFile,
			{ path: { composeId: await this.scopeId(options) }, body },
			options
		);
	}

	async saveGitSource(body: SaveComposeGitSource, options?: RequestOptions) {
		return this.request(
			saveComposeGitSource,
			{ path: { composeId: await this.scopeId(options) }, body },
			options
		);
	}

	async saveGitProviderSource(
		provider: GitProviderType,
		body: SaveComposeGitProviderSource,
		options?: RequestOptions
	) {
		return this.request(
			saveComposeGitProviderSource,
			{ path: { composeId: await this.scopeId(options), provider }, body },
			options
		);
	}

	async disconnectGitSource(options?: RequestOptions) {
		return this.request(
			disconnectComposeGitSource,
			{ path: { composeId: await this.scopeId(options) } },
			options
		);
	}

	async services(
		query: QueryOf<ListComposeServicesData> = {},
		options?: RequestOptions
	) {
		return this.request(
			listComposeServices,
			{ path: { composeId: await this.scopeId(options) }, query },
			options
		);
	}

	async databases(options?: RequestOptions) {
		return this.request(
			listComposeDatabases,
			{ path: { composeId: await this.scopeId(options) } },
			options
		);
	}

	async converted(options?: RequestOptions) {
		return this.request(
			getConvertedCompose,
			{ path: { composeId: await this.scopeId(options) } },
			options
		);
	}

	async cleanQueue(options?: RequestOptions) {
		return this.request(
			cleanComposeQueue,
			{ path: { composeId: await this.scopeId(options) } },
			options
		);
	}

	async deployWebhook(options?: RequestOptions) {
		return this.request(
			getComposeDeployWebhook,
			{ path: { composeId: await this.scopeId(options) } },
			options
		);
	}

	async refreshDeployWebhook(options?: RequestOptions) {
		return this.request(
			refreshComposeToken,
			{ path: { composeId: await this.scopeId(options) } },
			options
		);
	}
}
