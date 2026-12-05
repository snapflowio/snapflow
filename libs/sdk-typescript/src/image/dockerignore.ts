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

import * as pathe from 'pathe';
import picomatch from 'picomatch/posix.js';
import { nodeBuiltin } from '../utils/import.js';
import { isWithinDirectory } from './local-path.js';

const DOCKERIGNORE_FILE = '.dockerignore';
const LINE_SEPARATOR = /\r?\n/;
const COMMENT_MARKER = '#';
const NEGATION_MARKER = '!';
const CURRENT_DIRECTORY = '.';
const LEADING_RELATIVE_SEGMENTS = /^(?:\.?\/)+/;
const TRAILING_SEPARATORS = /\/+$/;
const IMPORT_ERROR_PREFIX = 'Reading .dockerignore is not supported: ';
const PATTERN_OPTIONS: picomatch.PicomatchOptions = {
	dot: true,
	nobrace: true,
	noextglob: true,
};

export type DockerignoreMatcher = (path: string) => boolean;

interface DockerignoreRule {
	negated: boolean;
	matches: picomatch.Matcher;
}

export function dockerignoreMatcher(contextRoot: string): DockerignoreMatcher {
	const fs = nodeBuiltin('node:fs', IMPORT_ERROR_PREFIX);
	const root = pathe.resolve(contextRoot);
	const file = pathe.join(root, DOCKERIGNORE_FILE);
	if (!fs.existsSync(file)) {
		return () => false;
	}
	const rules = fs
		.readFileSync(file, 'utf-8')
		.split(LINE_SEPARATOR)
		.map((line) => line.trim())
		.filter((line) => line && !line.startsWith(COMMENT_MARKER))
		.flatMap(parseRule);
	const hasExceptions = rules.some(({ negated }) => negated);
	return (path) => {
		const absolute = pathe.resolve(root, path);
		const relative = pathe.relative(root, absolute);
		if (
			relative === '' ||
			!isWithinDirectory(root, relative) ||
			!isExcluded(rules, relative)
		) {
			return false;
		}
		return !(
			hasExceptions &&
			fs.lstatSync(absolute, { throwIfNoEntry: false })?.isDirectory()
		);
	};
}

function parseRule(line: string): DockerignoreRule[] {
	const negated = line.startsWith(NEGATION_MARKER);
	const pattern = (negated ? line.slice(NEGATION_MARKER.length) : line)
		.trim()
		.replace(LEADING_RELATIVE_SEGMENTS, '')
		.replace(TRAILING_SEPARATORS, '');
	return pattern
		? [{ negated, matches: picomatch(pattern, PATTERN_OPTIONS) }]
		: [];
}

function isExcluded(
	rules: readonly DockerignoreRule[],
	relative: string
): boolean {
	const paths = selfAndParents(relative);
	return rules.reduce(
		(excluded, rule) =>
			paths.some((path) => rule.matches(path)) ? !rule.negated : excluded,
		false
	);
}

function selfAndParents(relative: string): string[] {
	const paths: string[] = [];
	for (
		let path = relative;
		path !== CURRENT_DIRECTORY;
		path = pathe.dirname(path)
	) {
		paths.push(path);
	}
	return paths;
}
