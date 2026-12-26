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
	activateSnapshot,
	type CreateSnapshot,
	createSnapshot,
	deactivateSnapshot,
	type GetAllSnapshotsData,
	type GetSnapshotBuildLogsData,
	getAllSnapshots,
	getSnapshot,
	getSnapshotBuildLogs,
	removeSnapshot,
	type Snapshot as SnapshotInfo,
	SnapshotState,
} from '@snapflow/api-client';
import {
	type ApiContext,
	ApiResource,
	idempotencyHeaders,
	type ListQueryOf,
	type QueryOf,
	type RequestOptions,
	sendRequest,
} from '../core/api-resource';
import { idOrName, NamedHandle } from '../core/scope';
import { SdkErrorCode } from '../errors/error-catalog';
import {
	SnapflowError,
	SnapflowWaitTimeoutError,
} from '../errors/snapflow-error';
import type { Image } from '../image/image';
import type { SnapshotBuildResources } from '../sandbox/sandbox-params';
import { abortableDelay } from '../utils/async';
import { toSnapshotResourceRequest } from '../utils/resources';
import { waitForState } from '../utils/state-wait';
import {
	assertNonNegativeTimeout,
	Deadline,
	NO_TIMEOUT_SECONDS,
} from '../utils/timeout';
import { forwardBuildLog, readSnapshotBuildLog } from './build-logs';
import { uploadImageContext } from './image-context';

export interface CreateSnapshotParams {
	name: string;
	image: string | Image;
	resources?: SnapshotBuildResources;
	entrypoint?: string[];
}

export interface CreateSnapshotOptions extends RequestOptions {
	onLogs?: (line: string) => void;
}

const SNAPSHOT_POLL_INTERVAL_MILLISECONDS = 1000;
const SNAPSHOT_BUILD_FAILED_NEXT_STEP =
	'Fix the cause named in the message, delete the failed snapshot, then create it again.';
const FAILED_SNAPSHOT_STATES: ReadonlySet<SnapshotState> = new Set([
	SnapshotState.Error,
	SnapshotState.BuildFailed,
]);
const TERMINAL_SNAPSHOT_STATES: ReadonlySet<SnapshotState> = new Set([
	SnapshotState.Active,
	...FAILED_SNAPSHOT_STATES,
]);

export class Snapshots extends ApiResource {
	list(query: ListQueryOf<GetAllSnapshotsData> = {}, options?: RequestOptions) {
		return this.paginate((cursor) =>
			this.request(getAllSnapshots, { query: { ...query, cursor } }, options)
		);
	}

	async create(
		params: CreateSnapshotParams,
		options: CreateSnapshotOptions = {}
	): Promise<SnapshotInfo> {
		const { onLogs, signal } = options;
		const timeout = options.timeout ?? NO_TIMEOUT_SECONDS;
		assertNonNegativeTimeout(timeout);
		const deadline = Deadline.after(timeout);
		const body = await this.createRequest(params, deadline, signal);
		const created = await this.request(
			createSnapshot,
			{ headers: idempotencyHeaders(options), body },
			{
				timeout: options.timeout === undefined ? undefined : NO_TIMEOUT_SECONDS,
				signal: deadline.signal(signal),
			}
		);
		const snapshot = await this.waitForBuild(created, deadline, options);
		if (onLogs && body.buildInfo) {
			await forwardBuildLog(
				() =>
					readSnapshotBuildLog(
						snapshot.id,
						{ client: this.context.client, signal },
						onLogs
					),
				onLogs,
				signal
			);
		}
		if (FAILED_SNAPSHOT_STATES.has(snapshot.state)) {
			throw new SnapflowError(
				`Snapshot ${snapshot.name} failed: ${snapshot.errorReason ?? snapshot.state}`,
				{
					code: SdkErrorCode.SNAPSHOT_FAILED,
					nextStep: SNAPSHOT_BUILD_FAILED_NEXT_STEP,
				}
			);
		}
		return snapshot;
	}

	private async createRequest(
		params: CreateSnapshotParams,
		deadline: Deadline,
		signal: AbortSignal | undefined
	): Promise<CreateSnapshot> {
		const base = {
			name: params.name,
			...toSnapshotResourceRequest(params.resources),
		};
		if (typeof params.image === 'string') {
			return {
				...base,
				imageName: params.image,
				entrypoint: params.entrypoint,
			};
		}
		return {
			...base,
			buildInfo: {
				contextHashes: await uploadImageContext(
					this.context.client,
					params.image,
					deadline,
					signal
				),
				dockerfileContent: params.entrypoint
					? params.image.entrypoint(params.entrypoint).dockerfile
					: params.image.dockerfile,
			},
		};
	}

	private async waitForBuild(
		created: SnapshotInfo,
		deadline: Deadline,
		{ onLogs, signal }: CreateSnapshotOptions
	): Promise<SnapshotInfo> {
		let current = created;
		onLogs?.(`Creating snapshot ${current.name} (${current.state})`);
		await waitForState({
			isPending: () => !TERMINAL_SNAPSHOT_STATES.has(current.state),
			awaitChange: async (remaining, requestSignal) => {
				await abortableDelay(
					Math.min(
						SNAPSHOT_POLL_INTERVAL_MILLISECONDS,
						remaining.remainingMilliseconds() ??
							SNAPSHOT_POLL_INTERVAL_MILLISECONDS
					),
					signal
				);
				const next = await this.request(
					getSnapshot,
					{ path: { id: current.id } },
					{ signal: requestSignal }
				);
				if (next.state !== current.state) {
					onLogs?.(`Creating snapshot ${next.name} (${next.state})`);
				}
				current = next;
			},
			failure: () => undefined,
			timeoutError: () =>
				new SnapflowWaitTimeoutError(
					`Snapshot ${current.name} did not finish building in time`,
					SdkErrorCode.SNAPSHOT_TIMEOUT,
					current.state
				),
			timeoutSeconds: deadline.remainingTimeoutSeconds(),
			signal,
		});
		return current;
	}
}

export function snapshotByName(
	context: ApiContext,
	nameOrId: string
): Snapshot {
	return new Snapshot(
		context,
		idOrName(
			nameOrId,
			async (name) =>
				(await sendRequest(context, getSnapshot, { path: { id: name } })).id
		)
	);
}

export class Snapshot extends NamedHandle {
	async get(options?: RequestOptions) {
		return this.request(
			getSnapshot,
			{ path: { id: await this.scopeId(options) } },
			options
		);
	}

	async delete(options?: RequestOptions) {
		return this.request(
			removeSnapshot,
			{ path: { id: await this.scopeId(options) } },
			options
		);
	}

	async activate(options?: RequestOptions) {
		return this.request(
			activateSnapshot,
			{ path: { id: await this.scopeId(options) } },
			options
		);
	}

	async deactivate(options?: RequestOptions) {
		return this.request(
			deactivateSnapshot,
			{ path: { id: await this.scopeId(options) } },
			options
		);
	}

	async buildLogs(
		query: QueryOf<GetSnapshotBuildLogsData> = {},
		options?: RequestOptions
	) {
		return this.request(
			getSnapshotBuildLogs,
			{ path: { id: await this.scopeId(options) }, query },
			options
		);
	}
}
