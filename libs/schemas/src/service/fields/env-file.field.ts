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
import * as z from 'zod';
import { type EnvFileEntry, parseEnvFileEntries } from '../utils/env-file.util';

export const ENV_NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_]{0,127}$/;
export const ENV_NAME_MESSAGE =
	'Variable names use up to 128 letters, digits and underscores and do not start with a digit';

const ENV_ASSIGNMENT_MESSAGE =
	'Write each variable as NAME=value. Start a comment with #';

const LINE_BREAK = /\r\n?|\n/;
const LINE = /[^\r\n]*(?:\r\n?|\n|$)/g;
const IGNORED_LINE = /^\s*(?:#.*)?$/;

function lineAt(text: string, offset: number): number {
	return text.slice(0, offset).split(LINE_BREAK).length;
}

function unassignedLine(
	text: string,
	entries: readonly EnvFileEntry[]
): number | null {
	let position = 0;
	for (const { 0: line, index } of text.matchAll(LINE)) {
		while ((entries[position]?.end ?? Number.POSITIVE_INFINITY) < index) {
			position += 1;
		}
		const next = entries[position]?.keyStart ?? Number.POSITIVE_INFINITY;
		if (next >= index + line.length && !IGNORED_LINE.test(line.trim())) {
			return lineAt(text, index);
		}
	}
	return null;
}

export const envFileField = z.string().superRefine((text, context) => {
	const entries = parseEnvFileEntries(text);
	const misnamed = entries.find(({ key }) => !ENV_NAME_PATTERN.test(key));
	if (misnamed) {
		context.addIssue({
			code: 'custom',
			message: `Line ${lineAt(text, misnamed.keyStart)}: ${ENV_NAME_MESSAGE}`,
		});
		return;
	}
	const line = unassignedLine(text, entries);
	if (line === null) return;
	context.addIssue({
		code: 'custom',
		message: `Line ${line}: ${ENV_ASSIGNMENT_MESSAGE}`,
	});
});
