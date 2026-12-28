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
 * SPDX-License-Identifier: Apache-2.0 AND BSD-2-Clause
 *
 * The line pattern is derived from dotenv (https://github.com/motdotla/dotenv):
 *
 * Copyright (c) 2015, Scott Motte
 * All rights reserved.
 *
 * Redistribution and use in source and binary forms, with or without
 * modification, are permitted provided that the following conditions are met:
 *
 * * Redistributions of source code must retain the above copyright notice, this
 *   list of conditions and the following disclaimer.
 *
 * * Redistributions in binary form must reproduce the above copyright notice,
 *   this list of conditions and the following disclaimer in the documentation
 *   and/or other materials provided with the distribution.
 *
 * THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
 * AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
 * IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
 * DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
 * FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
 * DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
 * SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
 * CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
 * OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
 * OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
 */

const QUOTES = ["'", '"', '`'] as const;
const DOUBLE_QUOTE = '"';
const BLANK = '[^\\S\\r\\n\\u2028\\u2029]';
const KEY = `[\\w.-]+(?=${BLANK}*=|:${BLANK})|[^\\s=#][^=\\r\\n]*(?==)`;
const VALUE = [
	...QUOTES.map(
		(quote) =>
			`${quote}(?:\\\\${quote}|[^${quote}])*${quote}(?=${BLANK}*(?:#|$))`
	),
	...QUOTES.map(
		(quote) => `${quote}[^${quote}]*${quote}[^${quote}#\\r\\n]*(?=#|$)`
	),
	...QUOTES.map((quote) => `${quote}(?![^${quote}]*${quote})[^\\r\\n]*`),
	'[^#\\r\\n]+',
].join('|');
const LINE = new RegExp(
	`^${BLANK}*(?:export${BLANK}+)?(${KEY})${BLANK}*[=:]${BLANK}*(?:(${VALUE})${BLANK}*)?(?:#.*)?$`,
	'dgm'
);
const ASSIGNMENT = /[=:]/;
const QUOTED_VALUE = /^(['"`])(?:([\s\S]*)\1|([\s\S]*?)\1[\s\S]*)$/;
const ESCAPED_NEWLINE = /\\n/g;
const LINE_ENDING = /\r\n?/g;
const NEWLINE = '\n';

export interface EnvFileEntry {
	key: string;
	value: string;
	keyStart: number;
	keyEnd: number;
	valueStart: number;
	valueEnd: number;
	end: number;
}

function decodeValue(raw: string): string {
	const quoted = QUOTED_VALUE.exec(raw);
	if (!quoted) return raw;
	const [, quote, whole, leading = ''] = quoted;
	const value = whole ?? leading;
	return quote === DOUBLE_QUOTE
		? value.replace(ESCAPED_NEWLINE, NEWLINE)
		: value;
}

function envFileEntry({
	indices,
	input,
	index,
	0: line,
}: RegExpExecArray): EnvFileEntry[] {
	const keyRange = indices?.[1];
	if (!keyRange) return [];
	const [keyStart, separator] = keyRange;
	const key = input.slice(keyStart, separator).trimEnd();
	const keyEnd = keyStart + key.length;
	const assigned = keyEnd + input.slice(keyEnd).search(ASSIGNMENT) + 1;
	const [valueStart, rawEnd] = indices[2] ?? [assigned, assigned];
	const raw = input.slice(valueStart, rawEnd).trimEnd();
	return [
		{
			key,
			value: decodeValue(raw),
			keyStart,
			keyEnd,
			valueStart,
			valueEnd: valueStart + raw.length,
			end: index + line.length,
		},
	];
}

export function parseEnvFileEntries(source: string): EnvFileEntry[] {
	return [...source.matchAll(LINE)].flatMap(envFileEntry);
}

export function parseEnvFile(source: string): Map<string, string> {
	return new Map(
		parseEnvFileEntries(source.replace(LINE_ENDING, NEWLINE)).map(
			({ key, value }) => [key, value]
		)
	);
}
