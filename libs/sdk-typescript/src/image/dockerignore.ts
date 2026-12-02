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

import ignore from 'ignore';
import * as pathe from 'pathe';
import { nodeBuiltin } from '../utils/import.js';
import { isWithinDirectory } from './local-path.js';

const DOCKERIGNORE_FILE = '.dockerignore';
const LINE_SEPARATOR = /\r?\n/;
const COMMENT_MARKER = '#';
const NEGATION_MARKER = '!';
const LEADING_RELATIVE_SEGMENTS = /^(?:\.?\/)+/;
const TRAILING_SEPARATORS = /\/+$/;
const IMPORT_ERROR_PREFIX = 'Reading .dockerignore is not supported: ';

export type DockerignoreMatcher = (path: string) => boolean;

export function dockerignoreMatcher(contextRoot: string): DockerignoreMatcher {
	const fs = nodeBuiltin('node:fs', IMPORT_ERROR_PREFIX);
	const root = pathe.resolve(contextRoot);
	const file = pathe.join(root, DOCKERIGNORE_FILE);
	if (!fs.existsSync(file)) {
		return () => false;
	}
	const matcher = ignore({ ignoreCase: false }).add(
		fs
			.readFileSync(file, 'utf-8')
			.split(LINE_SEPARATOR)
			.map((line) => line.trim())
			.filter((line) => line && !line.startsWith(COMMENT_MARKER))
			.flatMap(anchorPattern)
	);
	return (path) => {
		const relative = pathe.relative(root, pathe.resolve(root, path));
		return (
			relative !== '' &&
			isWithinDirectory(root, relative) &&
			matcher.ignores(relative)
		);
	};
}

function anchorPattern(line: string): string[] {
	const negated = line.startsWith(NEGATION_MARKER);
	const pattern = (negated ? line.slice(NEGATION_MARKER.length) : line)
		.trim()
		.replace(LEADING_RELATIVE_SEGMENTS, '')
		.replace(TRAILING_SEPARATORS, '');
	return pattern ? [`${negated ? NEGATION_MARKER : ''}/${pattern}`] : [];
}
