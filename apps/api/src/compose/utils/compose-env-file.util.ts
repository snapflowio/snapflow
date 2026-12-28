/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { posix } from 'node:path';

const ENVIRONMENT_FILE_NAME = '.env';

export interface ComposeEnvFile {
	path: string;
	content: string;
}

const ESCAPES: Readonly<Record<string, string>> = {
	'\\': '\\\\',
	'"': '\\"',
	$: '$$',
	'\r': '\\r',
	'\n': '\\n',
};
const ESCAPED_CHARACTER = /[\\"$\r\n]/g;

export function composeEnvFile(
	composePath: string,
	env: Readonly<Record<string, string>>
): ComposeEnvFile {
	const content = Object.entries(env)
		.map(
			([name, value]) =>
				`${name}="${value.replace(ESCAPED_CHARACTER, (character) => ESCAPES[character] ?? character)}"\n`
		)
		.join('');
	return {
		path: posix.join(posix.dirname(composePath), ENVIRONMENT_FILE_NAME),
		content,
	};
}
