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
	addFiles,
	checkoutBranch,
	cloneRepository,
	commitChanges,
	createBranch,
	deleteBranch,
	type GetCommitHistoryData,
	type GitAddRequest,
	type GitBranchRequest,
	type GitCheckoutRequest,
	type GitCloneRequest,
	type GitCommitRequest,
	type GitRepoRequest,
	getCommitHistory,
	getStatus,
	listBranches,
	pullChanges,
	pushChanges,
} from '@snapflow/toolbox-api-client';
import type { ToolboxClientProvider } from '../edge/edge-toolbox-session';

export class Git {
	constructor(private readonly toolbox: ToolboxClientProvider) {}

	async clone(request: GitCloneRequest): Promise<void> {
		await cloneRepository({ client: await this.toolbox(), body: request });
	}

	async status(path: string) {
		const { data } = await getStatus({
			client: await this.toolbox(),
			query: { path },
		});
		return data;
	}

	async add(request: GitAddRequest): Promise<void> {
		await addFiles({ client: await this.toolbox(), body: request });
	}

	async commit(request: GitCommitRequest) {
		const { data } = await commitChanges({
			client: await this.toolbox(),
			body: request,
		});
		return data;
	}

	async push(request: GitRepoRequest): Promise<void> {
		await pushChanges({ client: await this.toolbox(), body: request });
	}

	async pull(request: GitRepoRequest): Promise<void> {
		await pullChanges({ client: await this.toolbox(), body: request });
	}

	async branches(path: string) {
		const { data } = await listBranches({
			client: await this.toolbox(),
			query: { path },
		});
		return data;
	}

	async createBranch(request: GitBranchRequest): Promise<void> {
		await createBranch({ client: await this.toolbox(), body: request });
	}

	async deleteBranch(request: GitBranchRequest): Promise<void> {
		await deleteBranch({ client: await this.toolbox(), body: request });
	}

	async checkout(request: GitCheckoutRequest): Promise<void> {
		await checkoutBranch({ client: await this.toolbox(), body: request });
	}

	async history(query: GetCommitHistoryData['query']) {
		const { data } = await getCommitHistory({
			client: await this.toolbox(),
			query,
		});
		return data;
	}
}
