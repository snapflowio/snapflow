/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 *
 * The parse loop is ported from dotenv (https://github.com/motdotla/dotenv):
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
 *
 * SPDX-License-Identifier: BSD-2-Clause
 */

const LINE =
	/(?:^|^)\s*(?:export\s+)?([\w.-]+)(?:\s*=\s*?|:\s+?)(\s*'(?:\\'|[^'])*'|\s*"(?:\\"|[^"])*"|\s*`(?:\\`|[^`])*`|[^#\r\n]+)?\s*(?:#.*)?(?:$|$)/gm;
const LINE_ENDING = /\r\n?/gm;
const SURROUNDING_QUOTES = /^(['"`])([\s\S]*)\1$/gm;
const UNQUOTED_VALUE = '$2';
const DOUBLE_QUOTE = '"';
const ESCAPED_NEWLINE = /\\n/g;
const ESCAPED_CARRIAGE_RETURN = /\\r/g;

export function parseEnvFile(source: string): Map<string, string> {
	const variables = new Map<string, string>();
	for (const [, key, raw = ''] of source
		.replace(LINE_ENDING, '\n')
		.matchAll(LINE)) {
		if (key === undefined) continue;
		const trimmed = raw.trim();
		const value = trimmed.replace(SURROUNDING_QUOTES, UNQUOTED_VALUE);
		variables.set(
			key,
			trimmed.startsWith(DOUBLE_QUOTE)
				? value
						.replace(ESCAPED_NEWLINE, '\n')
						.replace(ESCAPED_CARRIAGE_RETURN, '\r')
				: value
		);
	}
	return variables;
}
