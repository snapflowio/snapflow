/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { RE2JS } from 're2js';
import { WATCH_PATH_COMPARISON_LIMIT } from '../constants/auto-deploy.constants';

const EXCLUSION_PREFIX = '!';
const ROOT_PREFIX = /^(?:\.?\/)+/;
const GLOB_TOKENS = /\*\*\/|\*+|[?{},]|\[[^\]/]+\]|\[|[^*?{},[]+/g;
const CHARACTER_CLASS = /^\[([!^](?=.))?(.+)\]$/su;
const CLASS_MEMBERS = /(.)-(.)|./gsu;
const CLASS_SYNTAX = /[\\[\]^-]/;

interface WatchRule {
	pattern: RE2JS;
	watched: boolean;
}

export function changesWatchedFile(
	watchPaths: readonly string[],
	changedFiles: readonly string[]
): boolean {
	if (
		totalLength(watchPaths) * totalLength(changedFiles) >
		WATCH_PATH_COMPARISON_LIMIT
	) {
		return true;
	}
	const rules = watchPaths.map(watchRule);
	const onlyExcludes = rules.every(({ watched }) => !watched);
	return changedFiles.some(
		(file) =>
			rules.findLast(({ pattern }) => pattern.matches(file))?.watched ??
			onlyExcludes
	);
}

function watchRule(path: string): WatchRule {
	const watched = !path.startsWith(EXCLUSION_PREFIX);
	const glob = watched ? path : path.slice(EXCLUSION_PREFIX.length);
	return {
		pattern: RE2JS.compile(`(?:${globExpression(glob)})(?:/.*)?`, RE2JS.DOTALL),
		watched,
	};
}

function globExpression(glob: string): string {
	const path = withoutTrailingSeparators(glob.replace(ROOT_PREFIX, ''));
	let depth = 0;
	const expression = (path.match(GLOB_TOKENS) ?? []).map((token) => {
		switch (token) {
			case '**/':
				return '(?:.*/)?';
			case '*':
				return '[^/]*';
			case '?':
				return '[^/]';
			case '{':
				depth += 1;
				return '(?:';
			case '}':
				if (depth === 0) return RE2JS.quote(token);
				depth -= 1;
				return ')';
			case ',':
				return depth > 0 ? '|' : token;
			default:
				return token.startsWith('*') ? '.*' : textExpression(token);
		}
	});
	return `${expression.join('')}${')'.repeat(depth)}`;
}

function textExpression(token: string): string {
	const literal = RE2JS.quote(token);
	const characterClass = CHARACTER_CLASS.exec(token);
	if (!characterClass) return literal;
	const [, negation, content] = characterClass;
	const members = content.replace(
		CLASS_MEMBERS,
		(member, from?: string, to?: string) =>
			from && to && Number(from.codePointAt(0)) <= Number(to.codePointAt(0))
				? `${classCharacter(from)}-${classCharacter(to)}`
				: Array.from(member, classCharacter).join('')
	);
	return `(?:${literal}|[${negation ? '^/' : ''}${members}])`;
}

function classCharacter(character: string): string {
	return CLASS_SYNTAX.test(character) ? `\\${character}` : character;
}

function withoutTrailingSeparators(path: string): string {
	let end = path.length;
	while (path[end - 1] === '/') end -= 1;
	return path.slice(0, end);
}

function totalLength(values: readonly string[]): number {
	return values.reduce((length, value) => length + value.length, 0);
}
