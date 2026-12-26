/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

const PLAIN_VALUE = /^(?:[^\s'"`#](?:[^\r\n#]*[^\s#])?)?$/;
const DOUBLE_QUOTE = '"';
const QUOTES = ["'", DOUBLE_QUOTE, '`'] as const;
const DOUBLE_QUOTE_ESCAPE = /\\[nr]/;

function envFileValue(name: string, value: string): string {
	if (PLAIN_VALUE.test(value)) return value;
	const quote = QUOTES.find(
		(candidate) =>
			!value.includes(candidate) &&
			!(candidate === DOUBLE_QUOTE && DOUBLE_QUOTE_ESCAPE.test(value))
	);
	if (!quote) {
		throw new Error(
			`The value of ${name} cannot be written to the .env file because of the quotes in it. Remove one kind of quote from the value, or turn off "Create environment file", then deploy again.`
		);
	}
	return `${quote}${value}${quote}`;
}

export function envFileContent(
	env: Readonly<Record<string, string>>
): string | undefined {
	const lines = Object.entries(env).map(
		([name, value]) => `${name}=${envFileValue(name, value)}\n`
	);
	return lines.length > 0 ? lines.join('') : undefined;
}
