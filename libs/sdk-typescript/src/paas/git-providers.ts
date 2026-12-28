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
	type CreateGitProvider,
	createGitProvider,
	deleteGitProvider,
	getGitOauthApplication,
	getGitProvider,
	type ListGitBranchesData,
	type ListGitRepositoriesData,
	type ListRemoteBranches,
	listGitBranches,
	listGitProviders,
	listGitRepositories,
	listRemoteGitBranches,
	testGitProvider,
	type UpdateGitProvider,
	updateGitProvider,
} from '@snapflow/api-client';
import {
	ApiResource,
	type QueryOf,
	type RequestOptions,
} from '../core/api-resource';
import { ResourceHandle } from '../core/scope';

export class GitProviders extends ApiResource {
	list(options?: RequestOptions) {
		return this.request(listGitProviders, {}, options);
	}

	create(body: CreateGitProvider, options?: RequestOptions) {
		return this.request(createGitProvider, { body }, options);
	}

	oauthApplication(options?: RequestOptions) {
		return this.request(getGitOauthApplication, {}, options);
	}

	remoteBranches(body: ListRemoteBranches, options?: RequestOptions) {
		return this.request(listRemoteGitBranches, { body }, options);
	}
}

export class GitProvider extends ResourceHandle {
	get(options?: RequestOptions) {
		return this.request(
			getGitProvider,
			{ path: { gitProviderId: this.id } },
			options
		);
	}

	update(body: UpdateGitProvider, options?: RequestOptions) {
		return this.request(
			updateGitProvider,
			{ path: { gitProviderId: this.id }, body },
			options
		);
	}

	delete(options?: RequestOptions) {
		return this.request(
			deleteGitProvider,
			{ path: { gitProviderId: this.id } },
			options
		);
	}

	test(options?: RequestOptions) {
		return this.request(
			testGitProvider,
			{ path: { gitProviderId: this.id } },
			options
		);
	}

	repositories(
		query: QueryOf<ListGitRepositoriesData> = {},
		options?: RequestOptions
	) {
		return this.request(
			listGitRepositories,
			{ path: { gitProviderId: this.id }, query },
			options
		);
	}

	branches(query: QueryOf<ListGitBranchesData>, options?: RequestOptions) {
		return this.request(
			listGitBranches,
			{ path: { gitProviderId: this.id }, query },
			options
		);
	}
}
