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

import { type ParseEntry, parse, quote } from 'shell-quote';

const SPECIAL_PARAMETER = /^\W?$/;
const PLAIN_WORD = /^[\w@%+=:,./-]+$/;

export const SHELL_SYNTAX_MESSAGE = "Wrap shell syntax in sh -c '…'";

function keepVariableReference(name: string): string {
	return SPECIAL_PARAMETER.test(name) ? `$${name}` : `\${${name}}`;
}

export function parseCommandWords(command: string): string[] | null {
	let parsed: ParseEntry[];
	try {
		parsed = parse(command, keepVariableReference);
	} catch {
		return null;
	}
	const words: string[] = [];
	for (const word of parsed) {
		if (typeof word === 'string') words.push(word);
		else if ('pattern' in word) words.push(word.pattern);
		else return null;
	}
	return words;
}

export function formatCommandWords(words: readonly string[]): string {
	return words
		.map((word) => (PLAIN_WORD.test(word) ? word : quote([word])))
		.join(' ');
}
