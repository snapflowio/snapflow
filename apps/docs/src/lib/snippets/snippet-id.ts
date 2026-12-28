/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	CODE_LANGUAGES,
	type CodeLanguage,
	OUTPUT_SNIPPET,
	SHELL_SNIPPETS,
	type ShellSnippet,
} from '../../config/code-languages';

export const SNIPPETS_ROOT = '/snippets/';

export type SnippetKind =
	| { readonly type: 'language'; readonly language: CodeLanguage }
	| { readonly type: 'shell'; readonly shell: ShellSnippet }
	| { readonly type: 'output' };

interface SnippetSuffix {
	readonly extension: string;
	readonly kind: SnippetKind;
}

const UNSORTED_SUFFIXES: readonly SnippetSuffix[] = [
	...CODE_LANGUAGES.map(
		(language): SnippetSuffix => ({
			extension: language.extension,
			kind: { type: 'language', language },
		})
	),
	...SHELL_SNIPPETS.map(
		(shell): SnippetSuffix => ({
			extension: shell.extension,
			kind: { type: 'shell', shell },
		})
	),
	{ extension: OUTPUT_SNIPPET.extension, kind: { type: 'output' } },
];

const SNIPPET_SUFFIXES = UNSORTED_SUFFIXES.toSorted(
	(left, right) => right.extension.length - left.extension.length
);

export interface SnippetPath {
	readonly id: string;
	readonly fileName: string;
	readonly kind: SnippetKind;
}

export function parseSnippetPath(path: string): SnippetPath {
	const rootIndex = path.indexOf(SNIPPETS_ROOT);
	const relative =
		rootIndex === -1 ? path : path.slice(rootIndex + SNIPPETS_ROOT.length);
	const suffix = SNIPPET_SUFFIXES.find(({ extension }) =>
		relative.endsWith(extension)
	);
	if (!suffix) {
		throw new Error(`Snippet file ${path} has no known extension`);
	}
	return {
		id: relative.slice(0, -suffix.extension.length),
		fileName: relative.slice(relative.lastIndexOf('/') + 1),
		kind: suffix.kind,
	};
}
