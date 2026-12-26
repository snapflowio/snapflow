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

import { LOG_LINE_SEPARATOR } from '../constants/log.constants';
import type { LogStream } from '../enums/log-stream.enum';

const CARRIAGE_RETURN_SUFFIX = /\r$/;

const LINE_ID_SEPARATOR = ':';

interface LogPosition {
	seq: number;
	container: string;
	stream: LogStream;
}

export interface LogRecord extends LogPosition {
	source: string;
	time: Date;
	data: string;
}

export interface LogRecordLine extends LogPosition {
	id: string;
	time: string;
	text: string;
}

export class LogLineAssembler {
	readonly #unfinished = new Map<string, LogRecordLine>();

	push({ source, data, time, ...position }: LogRecord): LogRecordLine[] {
		const key = [source, position.container, position.stream].join(
			LINE_ID_SEPARATOR
		);
		const unfinished = this.#unfinished.get(key);
		const started = { ...position, time: time.toISOString() };
		const lines = data.split(LOG_LINE_SEPARATOR).map((text, index) =>
			index === 0 && unfinished
				? { ...unfinished, text: unfinished.text + text }
				: {
						...started,
						id: [key, position.seq, index].join(LINE_ID_SEPARATOR),
						text,
					}
		);
		const last = lines.pop();
		if (last?.text) this.#unfinished.set(key, last);
		else this.#unfinished.delete(key);
		return lines.map(withoutCarriageReturn);
	}

	unfinished(): LogRecordLine[] {
		return [...this.#unfinished.values()].map(withoutCarriageReturn);
	}
}

function withoutCarriageReturn(line: LogRecordLine): LogRecordLine {
	return { ...line, text: line.text.replace(CARRIAGE_RETURN_SUFFIX, '') };
}

export function compareLogLines(
	left: Pick<LogRecordLine, 'seq' | 'time'>,
	right: Pick<LogRecordLine, 'seq' | 'time'>
): number {
	return Date.parse(left.time) - Date.parse(right.time) || left.seq - right.seq;
}
