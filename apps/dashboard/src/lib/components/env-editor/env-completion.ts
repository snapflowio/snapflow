/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type Completion,
	type CompletionContext,
	type CompletionResult,
	type CompletionSource,
	startCompletion,
} from '@codemirror/autocomplete';
import type { EditorView } from '@codemirror/view';
import { parseEnvKeys } from './env-keys.ts';

export const EnvScope = {
	Project: 'project',
	Environment: 'environment',
} as const;
export type EnvScope = (typeof EnvScope)[keyof typeof EnvScope];

export type EnvReferenceSources = Partial<Record<EnvScope, string | null>>;

const EnvReferenceNamespace = {
	Project: 'project.',
	Environment: 'environment.',
} as const;

const REFERENCE_OPEN = '${{';
const REFERENCE_CLOSE = '}}';
const REFERENCE_BEFORE_CURSOR = /\$\{\{[^}\n]*$/;
const NAMESPACE_SEPARATOR = '.';
const KEY_VALID_FOR = /^[A-Za-z0-9_]*$/;

const NAMESPACE_BY_SCOPE: Readonly<Record<EnvScope, string>> = {
	[EnvScope.Project]: EnvReferenceNamespace.Project,
	[EnvScope.Environment]: EnvReferenceNamespace.Environment,
};

export function envReference(source: EnvScope, key: string): string {
	return `${REFERENCE_OPEN}${NAMESPACE_BY_SCOPE[source]}${key}${REFERENCE_CLOSE}`;
}

const NAMESPACE_TYPE = 'namespace';
const VARIABLE_TYPE = 'variable';

const NAMESPACES: readonly {
	prefix: string;
	info: string;
	source: EnvScope;
}[] = [
	{
		prefix: EnvReferenceNamespace.Project,
		info: 'Shared project variables',
		source: EnvScope.Project,
	},
	{
		prefix: EnvReferenceNamespace.Environment,
		info: 'Shared environment variables',
		source: EnvScope.Environment,
	},
];

function applyAndContinue(
	view: EditorView,
	completion: Completion,
	from: number,
	to: number
): void {
	view.dispatch({
		changes: { from, to, insert: completion.label },
		selection: { anchor: from + completion.label.length },
	});
	startCompletion(view);
}

function applyAndClose(
	view: EditorView,
	completion: Completion,
	from: number,
	to: number
): void {
	const closed =
		view.state.sliceDoc(to, to + REFERENCE_CLOSE.length) === REFERENCE_CLOSE;
	view.dispatch({
		changes: {
			from,
			to,
			insert: closed ? completion.label : completion.label + REFERENCE_CLOSE,
		},
		selection: {
			anchor: from + completion.label.length + REFERENCE_CLOSE.length,
		},
	});
}

function keyOptions(env: string | null | undefined): Completion[] {
	return parseEnvKeys(env).map((key) => ({
		label: key,
		type: VARIABLE_TYPE,
		apply: applyAndClose,
	}));
}

export function envCompletionSource(
	references: () => EnvReferenceSources
): CompletionSource {
	return (context: CompletionContext): CompletionResult | null => {
		const match = context.matchBefore(REFERENCE_BEFORE_CURSOR);
		if (!match) return null;
		const inner = match.text.slice(REFERENCE_OPEN.length);
		const innerFrom = match.from + REFERENCE_OPEN.length;
		const sources = references();
		const namespaces = NAMESPACES.filter(
			({ source }) => sources[source] !== undefined
		);

		const namespace = namespaces.find(({ prefix }) => inner.startsWith(prefix));
		if (namespace) {
			const keyFrom = innerFrom + namespace.prefix.length;
			if (!KEY_VALID_FOR.test(context.state.sliceDoc(keyFrom, context.pos))) {
				return null;
			}
			return {
				from: keyFrom,
				options: keyOptions(sources[namespace.source]),
				validFor: KEY_VALID_FOR,
			};
		}
		if (inner.includes(NAMESPACE_SEPARATOR)) return null;

		return {
			from: innerFrom,
			options: [
				...namespaces.map(({ prefix, info }) => ({
					label: prefix,
					type: NAMESPACE_TYPE,
					info,
					apply: applyAndContinue,
				})),
				...keyOptions(context.state.doc.toString()),
			],
			validFor: KEY_VALID_FOR,
		};
	};
}
