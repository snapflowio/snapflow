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
	cancelDeployment,
	type DeployByTag,
	type DeploymentListItem,
	DeploymentStatus,
	deleteDeployment,
	deployByTag,
	type GetDeploymentLogsData,
	getDeployment,
	getDeploymentLogs,
	killDeployment,
	type ListDeploymentsData,
	listDeploymentQueue,
	listDeployments,
} from '@snapflow/api-client';
import {
	type ApiContext,
	ApiResource,
	type ListQueryOf,
	type QueryOf,
	type RequestOptions,
} from '../core/api-resource';
import type { FollowOptions } from '../core/followable';
import { SdkErrorCode } from '../errors/error-catalog';
import {
	SnapflowDeploymentError,
	SnapflowWaitTimeoutError,
} from '../errors/snapflow-error';
import { abortableDelay } from '../utils/async';
import { waitForState } from '../utils/state-wait';
import { assertNonNegativeTimeout, NO_TIMEOUT_SECONDS } from '../utils/timeout';
import {
	LOG_POLL_INTERVAL_MILLISECONDS,
	type LogStream,
	logStream,
} from './log-stream';

export interface DeploymentWaitOptions {
	timeout?: number;
	signal?: AbortSignal;
}

const PENDING_STATUSES: ReadonlySet<DeploymentStatus> = new Set([
	DeploymentStatus.Queued,
	DeploymentStatus.Running,
]);

export function isDeploymentPending({
	status,
}: Pick<DeploymentListItem, 'status'>): boolean {
	return PENDING_STATUSES.has(status);
}

export class Deployments extends ApiResource {
	list(query: ListQueryOf<ListDeploymentsData> = {}, options?: RequestOptions) {
		return this.paginate((cursor) =>
			this.request(listDeployments, { query: { ...query, cursor } }, options)
		);
	}

	queue(options?: RequestOptions) {
		return this.request(listDeploymentQueue, {}, options);
	}

	deployByTag(body: DeployByTag, options?: RequestOptions) {
		return this.request(deployByTag, { body }, options);
	}
}

export class Deployment extends ApiResource {
	constructor(
		context: ApiContext,
		readonly id: string
	) {
		super(context);
	}

	get(options?: RequestOptions) {
		return this.request(
			getDeployment,
			{ path: { deploymentId: this.id } },
			options
		);
	}

	cancel(options?: RequestOptions) {
		return this.request(
			cancelDeployment,
			{ path: { deploymentId: this.id } },
			options
		);
	}

	kill(options?: RequestOptions) {
		return this.request(
			killDeployment,
			{ path: { deploymentId: this.id } },
			options
		);
	}

	delete(options?: RequestOptions) {
		return this.request(
			deleteDeployment,
			{ path: { deploymentId: this.id } },
			options
		);
	}

	logs(
		query: QueryOf<GetDeploymentLogsData> = {},
		options: FollowOptions = {}
	): LogStream {
		return logStream(
			(tail) =>
				this.request(
					getDeploymentLogs,
					{ path: { deploymentId: this.id }, query: { ...query, tail } },
					options
				),
			async () => !isDeploymentPending(await this.get(options)),
			query.tail,
			options
		);
	}

	async wait({
		timeout = NO_TIMEOUT_SECONDS,
		signal,
	}: DeploymentWaitOptions = {}): Promise<DeploymentListItem> {
		assertNonNegativeTimeout(timeout);
		let deployment!: DeploymentListItem;
		await waitForState({
			isPending: () => !deployment || isDeploymentPending(deployment),
			awaitChange: async (deadline, requestSignal) => {
				deployment = await this.get({ signal: requestSignal });
				if (!isDeploymentPending(deployment)) return;
				await abortableDelay(
					Math.min(
						LOG_POLL_INTERVAL_MILLISECONDS,
						deadline.remainingMilliseconds() ?? LOG_POLL_INTERVAL_MILLISECONDS
					),
					signal
				);
			},
			failure: () =>
				deployment &&
				!isDeploymentPending(deployment) &&
				deployment.status !== DeploymentStatus.Done
					? new SnapflowDeploymentError(deployment)
					: undefined,
			timeoutError: () =>
				new SnapflowWaitTimeoutError(
					`Deployment ${this.id} did not finish within ${timeout} seconds`,
					SdkErrorCode.DEPLOYMENT_TIMEOUT,
					deployment?.status
				),
			timeoutSeconds: timeout,
			signal,
		});
		return deployment;
	}
}
