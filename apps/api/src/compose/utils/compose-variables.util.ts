/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	ENV_LIMIT_ISSUES,
	ENV_RESOLUTION_LIMITS,
} from '../../service/constants/env-resolution.constants';
import { SERVICE_ERRORS } from '../../service/exceptions/service-rule.exception';
import { COMPOSE_ERRORS } from '../exceptions/compose.exception';

const SIGIL = '$';
const OPEN_BRACE = '{';
const CLOSE_BRACE = '}';
const NAME = /^[A-Za-z_][A-Za-z0-9_]*/;
const BRACED = /^([A-Za-z_][A-Za-z0-9_]*)(?:(:?[-?+])([\s\S]*))?$/;

const OPERATOR = {
	DEFAULT_IF_EMPTY: ':-',
	DEFAULT_IF_UNSET: '-',
	REQUIRED_IF_EMPTY: ':?',
	REQUIRED_IF_UNSET: '?',
	ALTERNATE_IF_SET: ':+',
	ALTERNATE_IF_DEFINED: '+',
} as const;

type Operator = (typeof OPERATOR)[keyof typeof OPERATOR];

interface Scope {
	lookup(name: string): string | undefined;
	unset(name: string): void;
	expand(text: string): string;
}

function closingBraces(text: string): ReadonlyMap<number, number> {
	const closing = new Map<number, number>();
	const open: number[] = [];
	for (let index = 0; index < text.length; index++) {
		const character = text[index];
		if (character === SIGIL && text[index + 1] === OPEN_BRACE) {
			open.push(index);
			index++;
		} else if (character === CLOSE_BRACE) {
			const sigil = open.pop();
			if (sigil !== undefined) closing.set(sigil, index);
		}
	}
	return closing;
}

function applyOperator(
	name: string,
	value: string | undefined,
	operator: Operator,
	word: () => string
): string {
	switch (operator) {
		case OPERATOR.DEFAULT_IF_EMPTY:
			return value ? value : word();
		case OPERATOR.DEFAULT_IF_UNSET:
			return value ?? word();
		case OPERATOR.REQUIRED_IF_EMPTY:
			if (value) return value;
			throw COMPOSE_ERRORS.variableRequired(name, word());
		case OPERATOR.REQUIRED_IF_UNSET:
			if (value !== undefined) return value;
			throw COMPOSE_ERRORS.variableRequired(name, word());
		case OPERATOR.ALTERNATE_IF_SET:
			return value ? word() : '';
		case OPERATOR.ALTERNATE_IF_DEFINED:
			return value === undefined ? '' : word();
	}
}

function braced(expression: string, scope: Scope): string | undefined {
	const match = BRACED.exec(expression);
	if (!match) return undefined;
	const [, name = '', operator, word = ''] = match;
	const value = scope.lookup(name);
	if (operator) {
		return applyOperator(name, value, operator as Operator, () =>
			scope.expand(word)
		);
	}
	if (value === undefined) scope.unset(name);
	return value ?? '';
}

interface Expansion {
	value: string;
	end: number;
}

function expansionAt(
	text: string,
	sigil: number,
	closing: ReadonlyMap<number, number>,
	scope: Scope
): Expansion {
	const next = text[sigil + 1];
	if (next === SIGIL) return { value: SIGIL, end: sigil + 2 };
	if (next === OPEN_BRACE) {
		const close = closing.get(sigil);
		if (close !== undefined) {
			const value = braced(text.slice(sigil + 2, close), scope);
			if (value !== undefined) return { value, end: close + 1 };
		}
	}
	const name = NAME.exec(text.slice(sigil + 1))?.[0];
	const value = name === undefined ? undefined : scope.lookup(name);
	return name !== undefined && value !== undefined
		? { value, end: sigil + 1 + name.length }
		: { value: SIGIL, end: sigil + 1 };
}

function substitute(text: string, scope: Scope): string {
	const closing = closingBraces(text);
	let result = '';
	let index = 0;
	const append = (part: string) => {
		if (
			result.length + part.length >
			ENV_RESOLUTION_LIMITS.MAXIMUM_VALUE_LENGTH
		) {
			throw SERVICE_ERRORS.envReferenceInvalid(ENV_LIMIT_ISSUES.tooLong);
		}
		result += part;
	};
	for (
		let sigil = text.indexOf(SIGIL);
		sigil >= 0;
		sigil = text.indexOf(SIGIL, index)
	) {
		const expansion = expansionAt(text, sigil, closing, scope);
		append(text.slice(index, sigil));
		append(expansion.value);
		index = expansion.end;
	}
	append(text.slice(index));
	return result;
}

export interface ComposeVariables {
	variables: Record<string, string>;
	unset: string[];
}

export function interpolateComposeVariables(
	source: Readonly<Record<string, string>>
): ComposeVariables {
	const resolved = new Map<string, string>();
	const resolving = new Set<string>();
	const unset = new Set<string>();
	let depth = 0;
	let totalLength = 0;
	const scope: Scope = {
		lookup(name) {
			const cached = resolved.get(name);
			if (cached !== undefined) return cached;
			if (!Object.hasOwn(source, name) || resolving.has(name)) {
				return undefined;
			}
			resolving.add(name);
			const value = scope.expand(source[name] ?? '');
			resolving.delete(name);
			totalLength += value.length;
			if (totalLength > ENV_RESOLUTION_LIMITS.MAXIMUM_TOTAL_LENGTH) {
				throw SERVICE_ERRORS.envReferenceInvalid(
					ENV_LIMIT_ISSUES.tooLongTogether
				);
			}
			resolved.set(name, value);
			return value;
		},
		unset: (name) => unset.add(name),
		expand(text) {
			if (depth >= ENV_RESOLUTION_LIMITS.MAXIMUM_DEPTH) {
				throw SERVICE_ERRORS.envReferenceInvalid(
					ENV_LIMIT_ISSUES.tooDeep([...resolving].at(-1) ?? '')
				);
			}
			depth++;
			const value = substitute(text, scope);
			depth--;
			return value;
		},
	};
	const variables = Object.fromEntries(
		Object.keys(source).map((name) => [name, scope.lookup(name) ?? ''])
	);
	return { variables, unset: [...unset] };
}
