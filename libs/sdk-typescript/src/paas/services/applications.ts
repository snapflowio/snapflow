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
	cleanApplicationQueue,
	createApplicationDropUpload,
	disconnectApplicationGitSource,
	type GitProviderType,
	getApplication,
	getApplicationDeployWebhook,
	refreshApplicationToken,
	type SaveApplicationBuild,
	type SaveApplicationEnvironment,
	type SaveDockerfileSource,
	type SaveDockerSource,
	type SaveGitProviderSource,
	type SaveGitSource,
	saveApplicationBuild,
	saveApplicationDockerfileSource,
	saveApplicationDockerSource,
	saveApplicationDropSource,
	saveApplicationEnvironment,
	saveApplicationGitProviderSource,
	saveApplicationGitSource,
	type UpdateApplication,
	updateApplication,
} from '@snapflow/api-client';
import type { RequestOptions } from '../../core/api-resource';
import { ScopedResource } from '../../core/scope';
import { type SourceArchive, uploadSourceArchive } from './source-archive';

export class ServiceApplication extends ScopedResource {
	async get(options?: RequestOptions) {
		return this.request(
			getApplication,
			{ path: { applicationId: await this.scopeId(options) } },
			options
		);
	}

	async update(body: UpdateApplication, options?: RequestOptions) {
		return this.request(
			updateApplication,
			{ path: { applicationId: await this.scopeId(options) }, body },
			options
		);
	}

	async saveEnvironment(
		body: SaveApplicationEnvironment,
		options?: RequestOptions
	) {
		return this.request(
			saveApplicationEnvironment,
			{ path: { applicationId: await this.scopeId(options) }, body },
			options
		);
	}

	async saveBuild(body: SaveApplicationBuild, options?: RequestOptions) {
		return this.request(
			saveApplicationBuild,
			{ path: { applicationId: await this.scopeId(options) }, body },
			options
		);
	}

	async saveDockerSource(body: SaveDockerSource, options?: RequestOptions) {
		return this.request(
			saveApplicationDockerSource,
			{ path: { applicationId: await this.scopeId(options) }, body },
			options
		);
	}

	async saveDockerfileSource(
		body: SaveDockerfileSource,
		options?: RequestOptions
	) {
		return this.request(
			saveApplicationDockerfileSource,
			{ path: { applicationId: await this.scopeId(options) }, body },
			options
		);
	}

	async saveGitSource(body: SaveGitSource, options?: RequestOptions) {
		return this.request(
			saveApplicationGitSource,
			{ path: { applicationId: await this.scopeId(options) }, body },
			options
		);
	}

	async saveGitProviderSource(
		provider: GitProviderType,
		body: SaveGitProviderSource,
		options?: RequestOptions
	) {
		return this.request(
			saveApplicationGitProviderSource,
			{ path: { applicationId: await this.scopeId(options), provider }, body },
			options
		);
	}

	async disconnectGitSource(options?: RequestOptions) {
		return this.request(
			disconnectApplicationGitSource,
			{ path: { applicationId: await this.scopeId(options) } },
			options
		);
	}

	async uploadSource(
		{ zip, buildPath }: SourceArchive,
		options?: RequestOptions
	) {
		const applicationId = await this.scopeId(options);
		const hash = await uploadSourceArchive(
			this.context.fetch,
			zip,
			(body) =>
				this.request(
					createApplicationDropUpload,
					{ path: { applicationId }, body },
					options
				),
			options?.signal
		);
		return this.request(
			saveApplicationDropSource,
			{ path: { applicationId }, body: { hash, buildPath } },
			options
		);
	}

	async cleanQueue(options?: RequestOptions) {
		return this.request(
			cleanApplicationQueue,
			{ path: { applicationId: await this.scopeId(options) } },
			options
		);
	}

	async deployWebhook(options?: RequestOptions) {
		return this.request(
			getApplicationDeployWebhook,
			{ path: { applicationId: await this.scopeId(options) } },
			options
		);
	}

	async refreshDeployWebhook(options?: RequestOptions) {
		return this.request(
			refreshApplicationToken,
			{ path: { applicationId: await this.scopeId(options) } },
			options
		);
	}
}
