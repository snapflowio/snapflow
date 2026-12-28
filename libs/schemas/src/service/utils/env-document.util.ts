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

import { type EnvFileEntry, parseEnvFileEntries } from './env-file.util';

export const ENV_ASSIGNMENT = '=';
const LINE_BREAK = '\n';
const ESCAPED_LINE_BREAK = '\\n';
const PROBE_KEY = 'KEY';
const DOUBLE_QUOTE = '"';
const LITERAL_QUOTES = ["'", '`'] as const;
const QUOTES: readonly string[] = [...LITERAL_QUOTES, DOUBLE_QUOTE];

function reads(encoded: string, value: string): boolean {
	const [entry, ...others] = parseEnvFileEntries(
		`${PROBE_KEY}${ENV_ASSIGNMENT}${encoded}`
	);
	return others.length === 0 && entry?.value === value;
}

function encodeEnvValue(value: string): string | null {
	const candidates = [
		...(value === '' || QUOTES.some((quote) => value.startsWith(quote))
			? []
			: [value]),
		...LITERAL_QUOTES.filter((quote) => !value.includes(quote)).map(
			(quote) => `${quote}${value}${quote}`
		),
		...(value.includes(DOUBLE_QUOTE)
			? []
			: [
					`${DOUBLE_QUOTE}${value.replaceAll(LINE_BREAK, ESCAPED_LINE_BREAK)}${DOUBLE_QUOTE}`,
				]),
	];
	return candidates.find((candidate) => reads(candidate, value)) ?? null;
}

function splice(
	source: string,
	start: number,
	end: number,
	text: string
): string {
	return `${source.slice(0, start)}${text}${source.slice(end)}`;
}

export function setEnvValue(
	source: string,
	{ valueStart, valueEnd }: EnvFileEntry,
	value: string
): string | null {
	const encoded = encodeEnvValue(value);
	return encoded === null
		? null
		: splice(source, valueStart, valueEnd, encoded);
}

export function renameEnvKey(
	source: string,
	{ keyStart, keyEnd }: EnvFileEntry,
	key: string
): string {
	return splice(source, keyStart, keyEnd, key);
}

export function removeEnvEntry(
	source: string,
	{ keyStart, end }: EnvFileEntry
): string {
	const start = source.lastIndexOf(LINE_BREAK, keyStart - 1) + 1;
	return splice(
		source,
		keyStart === 0 ? 0 : start,
		source[end] === LINE_BREAK ? end + 1 : end,
		''
	);
}

export function appendEnvText(source: string, text: string): string {
	const separator =
		source === '' || source.endsWith(LINE_BREAK) ? '' : LINE_BREAK;
	return `${source}${separator}${text}`;
}

export function appendEnvEntry(
	source: string,
	key: string,
	value: string
): string | null {
	const encoded = encodeEnvValue(value);
	return encoded === null
		? null
		: appendEnvText(source, `${key}${ENV_ASSIGNMENT}${encoded}`);
}
