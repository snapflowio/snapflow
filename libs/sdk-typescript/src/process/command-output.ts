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
	type ToolboxAccess,
	withToolboxWebSocket,
} from '../edge/edge-toolbox-session';
import { AsyncQueue } from '../utils/async-queue';
import { type OutputStream, stdDemuxStream } from '../utils/stream';

export interface CommandOutput {
	stream: OutputStream;
	data: string;
}

export async function* followOutput(
	toolbox: ToolboxAccess,
	path: string,
	signal: AbortSignal | undefined
): AsyncGenerator<CommandOutput, void, undefined> {
	const stop = new AbortController();
	const queue = new AsyncQueue<CommandOutput>();
	withToolboxWebSocket(
		toolbox,
		path,
		(ws) =>
			stdDemuxStream(
				ws,
				(data) => queue.push({ stream: 'stdout', data }),
				(data) => queue.push({ stream: 'stderr', data })
			),
		signal ? AbortSignal.any([signal, stop.signal]) : stop.signal
	).then(
		() => queue.end(),
		(error: unknown) => queue.fail(error)
	);
	try {
		yield* queue;
	} finally {
		stop.abort();
	}
}
