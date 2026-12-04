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
	getAllSnapshots,
	getSnapshot,
	getSnapshotBuildLogsUrl,
	removeSnapshot,
	type SandboxClass,
	type SnapshotDto,
	type SnapshotPage as SnapshotPageDto,
	SnapshotState,
} from '@snapflow/api-client';
import type { Client } from '@snapflow/api-client/client';
import { readPresignedBuildLog } from './build-logs.js';
import {
	SnapflowError,
	SnapflowTimeoutError,
} from './errors/snapflow-error.js';
import type { Image } from './image.js';
import type { SnapshotBuildResources } from './snapflow.types.js';
import { type AbortOptions, abortableDelay } from './utils/async.js';
import { IDEMPOTENCY_KEY_HEADER, requestSignal } from './utils/http.js';
import {
	type IdempotentOperationOptions,
	resolveIdempotencyKey,
} from './utils/idempotency.js';
import { toResourceRequest } from './utils/resources.js';
import {
	assertNonNegativeTimeout,
	Deadline,
	NO_TIMEOUT_SECONDS,
} from './utils/timeout.js';

export type Snapshot = SnapshotDto & { __brand: 'Snapshot' };

export interface SnapshotPage extends Omit<SnapshotPageDto, 'items'> {
	items: Snapshot[];
}

export type CreateSnapshotParams = {
	name: string;
	image: string | Image;
	resources?: SnapshotBuildResources;
	entrypoint?: string[];
	sandboxClass?: SandboxClass;
};

export type CreateSnapshotOptions = {
	onLogs?: (chunk: string) => void;
	timeout?: number;
} & IdempotentOperationOptions &
	AbortOptions;

const SNAPSHOT_POLL_INTERVAL_MILLISECONDS = 1000;
const FAILED_SNAPSHOT_STATES: ReadonlySet<SnapshotState> = new Set([
	SnapshotState.Error,
	SnapshotState.BuildFailed,
]);
const TERMINAL_SNAPSHOT_STATES: ReadonlySet<SnapshotState> = new Set([
	SnapshotState.Active,
	...FAILED_SNAPSHOT_STATES,
]);

export class SnapshotService {
	constructor(private readonly client: Client) {}

	async list(cursor?: string, limit?: number): Promise<SnapshotPage> {
		const response = await getAllSnapshots({
			client: this.client,
			query: { cursor, limit },
		});
		return {
			items: response.data.items.map(
				(snapshot: SnapshotDto) => snapshot as Snapshot
			),
			nextCursor: response.data.nextCursor,
		};
	}

	async get(name: string): Promise<Snapshot> {
		const response = await getSnapshot({
			client: this.client,
			path: { id: name },
		});
		return response.data as Snapshot;
	}

	async delete(snapshot: Snapshot): Promise<void> {
		await removeSnapshot({ client: this.client, path: { id: snapshot.id } });
	}

	public async create(
		params: CreateSnapshotParams,
		options: CreateSnapshotOptions = {}
	): Promise<Snapshot> {
		const { onLogs, signal } = options;
		signal?.throwIfAborted();
		const timeout = options.timeout ?? NO_TIMEOUT_SECONDS;
		assertNonNegativeTimeout(timeout);
		const deadline = Deadline.after(timeout);
		const request = await this.createSnapshotRequest(params, signal);

		const created = (
			await createSnapshot({
				client: this.client,
				headers: {
					[IDEMPOTENCY_KEY_HEADER]: resolveIdempotencyKey(
						options.idempotencyKey
					),
				},
				body: request,
				signal: requestSignal(deadline.remainingTimeoutSeconds(), signal),
			})
		).data;
		const snapshot = await this.waitForTerminalState(
			created,
			deadline,
			onLogs,
			signal
		);

		if (onLogs) {
			await this.reportBuildResult(snapshot, request, onLogs, signal);
		}
		if (FAILED_SNAPSHOT_STATES.has(snapshot.state)) {
			throw new SnapflowError(
				`Failed to create snapshot. Name: ${snapshot.name} Reason: ${snapshot.errorReason}`
			);
		}
		return snapshot as Snapshot;
	}

	async activate(snapshot: Snapshot): Promise<Snapshot> {
		const response = await activateSnapshot({
			client: this.client,
			path: { id: snapshot.id },
		});
		return response.data as Snapshot;
	}

	private async createSnapshotRequest(
		params: CreateSnapshotParams,
		signal: AbortSignal | undefined
	): Promise<CreateSnapshot> {
		const request: CreateSnapshot = {
			name: params.name,
			sandboxClass: params.sandboxClass,
			...toResourceRequest(params.resources),
		};
		if (typeof params.image === 'string') {
			request.imageName = params.image;
			request.entrypoint = params.entrypoint;
			return request;
		}
		request.buildInfo = {
			contextHashes: await SnapshotService.processImageContext(
				this.client,
				params.image,
				signal
			),
			dockerfileContent: params.entrypoint
				? params.image.entrypoint(params.entrypoint).dockerfile
				: params.image.dockerfile,
		};
		return request;
	}

	private async waitForTerminalState(
		snapshot: SnapshotDto,
		deadline: Deadline,
		onLogs: ((chunk: string) => void) | undefined,
		signal: AbortSignal | undefined
	): Promise<SnapshotDto> {
		onLogs?.(`Creating snapshot ${snapshot.name} (${snapshot.state})`);
		let current = snapshot;
		while (!TERMINAL_SNAPSHOT_STATES.has(current.state)) {
			if (deadline.isExpired()) {
				throw new SnapflowTimeoutError(
					`Timed out waiting for snapshot ${current.name} to finish building`
				);
			}
			await abortableDelay(
				Math.min(
					SNAPSHOT_POLL_INTERVAL_MILLISECONDS,
					deadline.remainingMilliseconds() ??
						SNAPSHOT_POLL_INTERVAL_MILLISECONDS
				),
				signal
			);
			const next = (
				await getSnapshot({
					client: this.client,
					path: { id: current.name },
					signal: requestSignal(deadline.remainingTimeoutSeconds(), signal),
				})
			).data;
			if (next.state !== current.state) {
				onLogs?.(`Creating snapshot ${next.name} (${next.state})`);
			}
			current = next;
		}
		return current;
	}

	private async reportBuildResult(
		snapshot: SnapshotDto,
		request: CreateSnapshot,
		onLogs: (chunk: string) => void,
		signal: AbortSignal | undefined
	): Promise<void> {
		if (request.buildInfo) {
			const response = await getSnapshotBuildLogsUrl({
				client: this.client,
				path: { id: snapshot.id },
				signal,
			});
			await readPresignedBuildLog(response.data.url, onLogs, signal);
		}
		if (snapshot.state === SnapshotState.Active) {
			onLogs(`Created snapshot ${snapshot.name} (${snapshot.state})`);
		}
	}

	static async processImageContext(
		client: Client,
		image: Image,
		signal?: AbortSignal
	): Promise<string[]> {
		if (!image.contextList?.length) {
			return [];
		}

		const { uploadBuildContexts } = await import('./object-storage.js');
		return uploadBuildContexts(client, image.contextList, signal);
	}
}
