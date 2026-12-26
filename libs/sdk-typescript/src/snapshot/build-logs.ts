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
	getSandboxBuildLogs,
	getSnapshotBuildLogs,
	type LogLines,
} from '@snapflow/api-client';
import type { Client } from '@snapflow/api-client/client';

const BUILD_LOG_TAIL = 10_000;
const BUILD_LOG_UNAVAILABLE_PREFIX = 'Build log unavailable: ';

export type BuildLogHandler = (line: string) => void;

export interface BuildLogRequest {
	client: Client;
	signal?: AbortSignal;
}

export async function readSandboxBuildLog(
	sandboxId: string,
	request: BuildLogRequest,
	onLine: BuildLogHandler
): Promise<void> {
	const response = await getSandboxBuildLogs({
		client: request.client,
		path: { sandboxIdOrName: sandboxId },
		query: { tail: BUILD_LOG_TAIL },
		signal: request.signal,
	});
	emitLogLines(response.data, onLine);
}

export async function readSnapshotBuildLog(
	snapshotId: string,
	request: BuildLogRequest,
	onLine: BuildLogHandler
): Promise<void> {
	const response = await getSnapshotBuildLogs({
		client: request.client,
		path: { id: snapshotId },
		query: { tail: BUILD_LOG_TAIL },
		signal: request.signal,
	});
	emitLogLines(response.data, onLine);
}

export async function forwardBuildLog(
	read: () => Promise<void>,
	onLine: BuildLogHandler,
	signal?: AbortSignal
): Promise<void> {
	try {
		await read();
	} catch (error) {
		signal?.throwIfAborted();
		onLine(
			`${BUILD_LOG_UNAVAILABLE_PREFIX}${error instanceof Error ? error.message : String(error)}`
		);
	}
}

function emitLogLines(logs: LogLines, onLine: BuildLogHandler): void {
	for (const line of logs.lines) {
		onLine(line.text);
	}
}
