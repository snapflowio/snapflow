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

import type { LogLine, LogLines } from '@snapflow/api-client';
import { LOG_TAIL } from '@snapflow/schemas/log/constants/log.constants';
import { Followable, type FollowOptions } from '../core/followable';
import { SnapflowValidationError } from '../errors/snapflow-error';
import { abortableDelay } from '../utils/async';

export const LOG_POLL_INTERVAL_MILLISECONDS = 2_000;

export type LogStream = Followable<LogLine[], LogLine>;

type LogWindowReader = (tail: number | undefined) => Promise<LogLines>;

function assertTail(tail: number): void {
	if (
		!Number.isInteger(tail) ||
		tail < LOG_TAIL.MINIMUM ||
		tail > LOG_TAIL.MAXIMUM
	) {
		throw new SnapflowValidationError(
			`tail must be an integer between ${LOG_TAIL.MINIMUM} and ${LOG_TAIL.MAXIMUM}`
		);
	}
}

async function* followLogs(
	fetchLines: LogWindowReader,
	isFinished: () => Promise<boolean>,
	tail: number = LOG_TAIL.MAXIMUM,
	signal?: AbortSignal
): AsyncGenerator<LogLine> {
	assertTail(tail);
	let known: ReadonlySet<string> | undefined;
	for (;;) {
		signal?.throwIfAborted();
		const finished = await isFinished();
		const { lines } = await fetchLines(LOG_TAIL.MAXIMUM);
		const previous = known;
		known = new Set(lines.map(({ id }) => id));
		yield* previous
			? lines.filter(({ id }) => !previous.has(id))
			: lines.slice(-tail);
		if (finished) return;
		await abortableDelay(LOG_POLL_INTERVAL_MILLISECONDS, signal);
	}
}

export function logStream(
	fetchLines: LogWindowReader,
	isFinished: () => Promise<boolean>,
	tail: number | undefined,
	{ signal }: FollowOptions = {}
): LogStream {
	return new Followable(
		async () => (await fetchLines(tail)).lines,
		() => followLogs(fetchLines, isFinished, tail, signal)
	);
}
